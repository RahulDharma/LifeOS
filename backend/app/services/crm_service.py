from datetime import datetime, timezone
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.ai.schemas.ai_request import AIProviderGenerateRequest
from app.ai.services.provider_manager import provider_manager
from app.models.crm_bi import Customer, CustomerInteraction
from app.schemas.crm import (
    CustomerCreateRequest,
    CustomerDetailResponse,
    CustomerInsightsResponse,
    CustomerInteractionCreateRequest,
    CustomerInteractionResponse,
    CustomerSummaryResponse,
    CustomerUpdateRequest,
)


def _ensure_utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def _interaction_to_schema(row: CustomerInteraction) -> CustomerInteractionResponse:
    return CustomerInteractionResponse(
        id=str(row.id),
        customer_id=str(row.customer_id),
        channel=row.channel,
        summary=row.summary,
        next_step=row.next_step,
        occurred_at=_ensure_utc(row.occurred_at).isoformat(),
        created_at=_ensure_utc(row.created_at).isoformat() if row.created_at else None,
    )


def _build_customer_summary(
    db: Session, customer: Customer
) -> tuple[CustomerSummaryResponse, list[CustomerInteraction]]:
    interactions = db.execute(
        select(CustomerInteraction)
        .where(
            CustomerInteraction.customer_id == customer.id,
            CustomerInteraction.business_id == customer.business_id,
        )
        .order_by(CustomerInteraction.occurred_at.desc())
    ).scalars().all()

    latest = interactions[0] if interactions else None
    needs_followup = bool(
        customer.status == "active"
        and (
            (latest is not None and bool(latest.next_step))
            or (latest is None and customer.stage.lower() not in ("closed won", "closed lost"))
        )
    )

    summary = CustomerSummaryResponse(
        id=str(customer.id),
        name=customer.name,
        email=customer.email,
        phone=customer.phone,
        company=customer.company,
        stage=customer.stage,
        status=customer.status,
        notes=customer.notes,
        interaction_count=len(interactions),
        last_interaction_at=_ensure_utc(latest.occurred_at).isoformat() if latest else None,
        last_interaction_summary=latest.summary if latest else None,
        next_step=latest.next_step if latest else None,
        needs_followup=needs_followup,
        created_at=_ensure_utc(customer.created_at).isoformat() if customer.created_at else None,
        updated_at=_ensure_utc(customer.updated_at).isoformat() if customer.updated_at else None,
    )
    return summary, list(interactions)


def list_customers(
    db: Session,
    business_id: UUID,
    *,
    q: str | None = None,
    status_filter: str = "all",
    sort_by: str = "created",
) -> list[CustomerSummaryResponse]:
    stmt = select(Customer).where(Customer.business_id == business_id)
    if status_filter != "all":
        stmt = stmt.where(Customer.status == status_filter)

    if sort_by == "name":
        stmt = stmt.order_by(func.lower(Customer.name).asc())
    else:
        stmt = stmt.order_by(Customer.created_at.desc())

    rows = db.execute(stmt).scalars().all()
    summaries = [_build_customer_summary(db, row)[0] for row in rows]

    if q and q.strip():
        needle = q.strip().lower()
        summaries = [
            c
            for c in summaries
            if needle in c.name.lower()
            or (c.email and needle in c.email.lower())
            or (c.company and needle in c.company.lower())
            or needle in c.stage.lower()
            or (c.notes and needle in c.notes.lower())
        ]

    return summaries


def create_customer(
    db: Session,
    user_id: UUID,
    business_id: UUID,
    payload: CustomerCreateRequest,
) -> CustomerSummaryResponse:
    clean_email = str(payload.email).strip().lower() if payload.email else None
    if clean_email:
        existing = db.execute(
            select(Customer).where(
                Customer.business_id == business_id,
                func.lower(Customer.email) == clean_email,
            )
        ).scalar_one_or_none()
        if existing is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="A customer with this email already exists in this workspace.",
            )

    customer = Customer(
        user_id=user_id,
        business_id=business_id,
        name=payload.name.strip(),
        email=clean_email,
        phone=payload.phone.strip() if payload.phone else None,
        company=payload.company.strip(),
        stage=payload.stage.strip(),
        status=payload.status,
        notes=payload.notes.strip() if payload.notes else None,
    )
    db.add(customer)
    db.commit()
    db.refresh(customer)
    return _build_customer_summary(db, customer)[0]


def get_customer_detail(
    db: Session, business_id: UUID, customer_id: UUID
) -> CustomerDetailResponse | None:
    customer = db.execute(
        select(Customer).where(Customer.id == customer_id, Customer.business_id == business_id)
    ).scalar_one_or_none()
    if customer is None:
        return None

    summary, interactions = _build_customer_summary(db, customer)
    return CustomerDetailResponse(
        **summary.model_dump(),
        interactions=[_interaction_to_schema(i) for i in interactions],
    )


def update_customer(
    db: Session,
    business_id: UUID,
    customer_id: UUID,
    payload: CustomerUpdateRequest,
) -> CustomerSummaryResponse | None:
    customer = db.execute(
        select(Customer).where(Customer.id == customer_id, Customer.business_id == business_id)
    ).scalar_one_or_none()
    if customer is None:
        return None

    if payload.clear_email:
        customer.email = None
    elif payload.email is not None:
        clean_email = str(payload.email).strip().lower()
        existing = db.execute(
            select(Customer).where(
                Customer.business_id == business_id,
                func.lower(Customer.email) == clean_email,
                Customer.id != customer_id,
            )
        ).scalar_one_or_none()
        if existing is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Another customer with this email already exists in this workspace.",
            )
        customer.email = clean_email

    if payload.name is not None:
        customer.name = payload.name.strip()
    if payload.phone is not None:
        customer.phone = payload.phone.strip() or None
    if payload.company is not None:
        customer.company = payload.company.strip()
    if payload.stage is not None:
        customer.stage = payload.stage.strip()
    if payload.status is not None:
        customer.status = payload.status
    if payload.notes is not None:
        customer.notes = payload.notes.strip() or None

    db.commit()
    db.refresh(customer)
    return _build_customer_summary(db, customer)[0]


def delete_customer(db: Session, business_id: UUID, customer_id: UUID) -> bool:
    customer = db.execute(
        select(Customer).where(Customer.id == customer_id, Customer.business_id == business_id)
    ).scalar_one_or_none()
    if customer is None:
        return False
    db.delete(customer)
    db.commit()
    return True


def create_customer_interaction(
    db: Session,
    user_id: UUID,
    business_id: UUID,
    customer_id: UUID,
    payload: CustomerInteractionCreateRequest,
) -> CustomerInteractionResponse | None:
    customer = db.execute(
        select(Customer).where(Customer.id == customer_id, Customer.business_id == business_id)
    ).scalar_one_or_none()
    if customer is None:
        return None

    occurred = _ensure_utc(payload.occurred_at) if payload.occurred_at else datetime.now(timezone.utc)
    interaction = CustomerInteraction(
        customer_id=customer.id,
        user_id=user_id,
        business_id=business_id,
        channel=payload.channel,
        summary=payload.summary.strip(),
        next_step=payload.next_step.strip() if payload.next_step else None,
        occurred_at=occurred,
    )
    db.add(interaction)
    customer.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(interaction)
    return _interaction_to_schema(interaction)


async def generate_customer_insights(
    db: Session,
    business_id: UUID,
    customer_id: UUID,
) -> CustomerInsightsResponse | None:
    detail = get_customer_detail(db, business_id, customer_id)
    if detail is None:
        return None

    if detail.interaction_count == 0 and not detail.notes:
        return CustomerInsightsResponse(
            customer_id=detail.id,
            insights_available=False,
            summary="Insufficient customer data. Log at least one interaction or add customer notes before generating AI insights.",
            suggested_next_steps=[],
            is_ai_generated=True,
        )

    history_lines = [
        f"- [{i.occurred_at[:10]}] ({i.channel}): {i.summary}"
        + (f" | Next step: {i.next_step}" if i.next_step else "")
        for i in detail.interactions[:8]
    ]
    prompt = (
        f"Customer: {detail.name} ({detail.company or 'No company'})\n"
        f"Stage: {detail.stage} | Status: {detail.status}\n"
        f"Notes: {detail.notes or 'None'}\n"
        f"Recent Interactions:\n" + ("\n".join(history_lines) if history_lines else "None") + "\n\n"
        "Provide a concise 2-3 sentence executive summary of the relationship status and "
        "up to 3 practical suggested next steps. Do not invent facts."
    )

    try:
        provider = provider_manager.get_provider()
        if provider.is_available():
            result = await provider.generate(
                AIProviderGenerateRequest(
                    messages=[{"role": "user", "content": prompt}],
                    system_instruction=(
                        "You are the LifeOS CRM Intelligence Assistant. Summarize only the "
                        "provided customer records. Clearly frame recommendations as suggestions."
                    ),
                    max_tokens=300,
                )
            )
            text = (result.content or "").strip()
            if text:
                return CustomerInsightsResponse(
                    customer_id=detail.id,
                    insights_available=True,
                    summary=text,
                    suggested_next_steps=[detail.next_step] if detail.next_step else [],
                    is_ai_generated=True,
                )
    except Exception:
        pass

    # Deterministic fallback from real recorded data
    steps: list[str] = []
    if detail.next_step:
        steps.append(detail.next_step)
    elif detail.needs_followup:
        steps.append(f"Schedule a follow-up check-in with {detail.name}.")

    return CustomerInsightsResponse(
        customer_id=detail.id,
        insights_available=True,
        summary=(
            f"{detail.name} is currently in stage '{detail.stage}' ({detail.status}) with "
            f"{detail.interaction_count} recorded interaction(s)."
        ),
        suggested_next_steps=steps,
        is_ai_generated=True,
    )
