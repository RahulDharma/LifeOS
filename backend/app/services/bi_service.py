import json
from collections import defaultdict
from datetime import datetime, timezone
from decimal import Decimal
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.ai.schemas.ai_request import AIProviderGenerateRequest
from app.ai.services.provider_manager import provider_manager
from app.models.crm_bi import BusinessActivity
from app.schemas.bi import (
    BIAnalyzeRequest,
    BIAnalyzeResponse,
    BusinessActivityCreateRequest,
    BusinessActivityResponse,
    BusinessActivityUpdateRequest,
    BusinessSummaryResponse,
    CategoryBreakdownItem,
    MonthlyBreakdownItem,
)


def _ensure_utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def _activity_to_schema(row: BusinessActivity) -> BusinessActivityResponse:
    meta = row.metadata_json or {}
    return BusinessActivityResponse(
        id=str(row.id),
        activity_type=row.activity_type,
        title=row.title,
        amount=float(row.amount) if row.amount is not None else 0.0,
        currency=row.currency,
        category=str(meta.get("category") or "General"),
        notes=meta.get("notes"),
        recorded_at=_ensure_utc(row.recorded_at).isoformat(),
        created_at=_ensure_utc(row.created_at).isoformat() if row.created_at else None,
    )


def list_activities(
    db: Session,
    business_id: UUID,
    *,
    activity_type: str | None = None,
    category: str | None = None,
    q: str | None = None,
    start_date: datetime | None = None,
    end_date: datetime | None = None,
    sort_by: str = "date_desc",
) -> list[BusinessActivityResponse]:
    rows = db.execute(
        select(BusinessActivity)
        .where(BusinessActivity.business_id == business_id)
        .order_by(BusinessActivity.recorded_at.desc())
    ).scalars().all()

    items = [_activity_to_schema(r) for r in rows]

    if activity_type and activity_type != "all":
        items = [a for a in items if a.activity_type == activity_type]
    if category and category != "all":
        cat_lower = category.strip().lower()
        items = [a for a in items if a.category.lower() == cat_lower]
    if start_date is not None:
        start_iso = _ensure_utc(start_date).isoformat()
        items = [a for a in items if a.recorded_at >= start_iso]
    if end_date is not None:
        end_iso = _ensure_utc(end_date).isoformat()
        items = [a for a in items if a.recorded_at <= end_iso]
    if q and q.strip():
        needle = q.strip().lower()
        items = [
            a
            for a in items
            if needle in a.title.lower()
            or needle in a.category.lower()
            or (a.notes and needle in a.notes.lower())
        ]

    if sort_by == "date_asc":
        items.sort(key=lambda a: a.recorded_at)
    elif sort_by == "amount_desc":
        items.sort(key=lambda a: a.amount, reverse=True)
    elif sort_by == "amount_asc":
        items.sort(key=lambda a: a.amount)
    else:
        items.sort(key=lambda a: a.recorded_at, reverse=True)

    return items


def create_activity(
    db: Session,
    user_id: UUID,
    business_id: UUID,
    payload: BusinessActivityCreateRequest,
) -> BusinessActivityResponse:
    recorded = _ensure_utc(payload.recorded_at) if payload.recorded_at else datetime.now(timezone.utc)
    meta = {
        "category": payload.category.strip() or "General",
        "notes": payload.notes.strip() if payload.notes else None,
    }
    record = BusinessActivity(
        user_id=user_id,
        business_id=business_id,
        activity_type=payload.activity_type,
        title=payload.title.strip(),
        amount=payload.amount,
        currency=payload.currency,
        metadata_json=meta,
        recorded_at=recorded,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return _activity_to_schema(record)


def update_activity(
    db: Session,
    business_id: UUID,
    activity_id: UUID,
    payload: BusinessActivityUpdateRequest,
) -> BusinessActivityResponse | None:
    record = db.execute(
        select(BusinessActivity).where(
            BusinessActivity.id == activity_id,
            BusinessActivity.business_id == business_id,
        )
    ).scalar_one_or_none()
    if record is None:
        return None

    meta = dict(record.metadata_json or {})
    if payload.activity_type is not None:
        record.activity_type = payload.activity_type
    if payload.title is not None:
        record.title = payload.title.strip()
    if payload.amount is not None:
        record.amount = payload.amount
    if payload.currency is not None:
        record.currency = payload.currency
    if payload.category is not None:
        meta["category"] = payload.category.strip() or "General"
    if payload.notes is not None:
        meta["notes"] = payload.notes.strip() or None
    if payload.recorded_at is not None:
        record.recorded_at = _ensure_utc(payload.recorded_at)

    record.metadata_json = meta
    db.commit()
    db.refresh(record)
    return _activity_to_schema(record)


def delete_activity(db: Session, business_id: UUID, activity_id: UUID) -> bool:
    record = db.execute(
        select(BusinessActivity).where(
            BusinessActivity.id == activity_id,
            BusinessActivity.business_id == business_id,
        )
    ).scalar_one_or_none()
    if record is None:
        return False
    db.delete(record)
    db.commit()
    return True


def get_business_summary(
    db: Session,
    business_id: UUID,
    *,
    start_date: datetime | None = None,
    end_date: datetime | None = None,
) -> BusinessSummaryResponse:
    items = list_activities(
        db,
        business_id,
        start_date=start_date,
        end_date=end_date,
        sort_by="date_desc",
    )

    if not items:
        return BusinessSummaryResponse(
            currency="USD",
            activity_count=0,
            has_data=False,
            total_revenue=0.0,
            total_expenses=0.0,
            net_balance=0.0,
            current_month_revenue=0.0,
            current_month_expenses=0.0,
            previous_month_revenue=0.0,
            previous_month_expenses=0.0,
            has_prior_month_data=False,
            monthly_breakdown=[],
            category_breakdown=[],
            recent_activities=[],
            insufficient_data_note="No financial activity recorded yet. Add revenue or expense entries to compute real metrics.",
        )

    currency = items[0].currency
    distinct_currencies = sorted({a.currency for a in items})
    currency_items = [a for a in items if a.currency == currency]

    now = datetime.now(timezone.utc)
    cur_month = now.strftime("%Y-%m")
    prev_year = now.year - 1 if now.month == 1 else now.year
    prev_m = 12 if now.month == 1 else now.month - 1
    prev_month = f"{prev_year:04d}-{prev_m:02d}"

    total_rev = Decimal("0")
    total_exp = Decimal("0")
    monthly_rev: dict[str, Decimal] = defaultdict(Decimal)
    monthly_exp: dict[str, Decimal] = defaultdict(Decimal)
    cat_totals: dict[tuple[str, str], list[Decimal | int]] = {}

    for act in currency_items:
        amt = Decimal(str(act.amount))
        month_key = act.recorded_at[:7]
        if act.activity_type == "revenue":
            total_rev += amt
            monthly_rev[month_key] += amt
        elif act.activity_type == "expense":
            total_exp += amt
            monthly_exp[month_key] += amt

        key = (act.category, act.activity_type)
        if key not in cat_totals:
            cat_totals[key] = [Decimal("0"), 0]
        cat_totals[key][0] = Decimal(cat_totals[key][0]) + amt
        cat_totals[key][1] = int(cat_totals[key][1]) + 1

    all_months = sorted(set(monthly_rev.keys()) | set(monthly_exp.keys()))
    monthly_breakdown = [
        MonthlyBreakdownItem(
            month=m,
            revenue=float(monthly_rev[m]),
            expenses=float(monthly_exp[m]),
            net=float(monthly_rev[m] - monthly_exp[m]),
        )
        for m in all_months
    ]

    category_breakdown = [
        CategoryBreakdownItem(
            category=cat,
            activity_type=atype,
            total=float(vals[0]),
            count=int(vals[1]),
        )
        for (cat, atype), vals in sorted(
            cat_totals.items(), key=lambda kv: float(kv[1][0]), reverse=True
        )
    ]

    has_prior_month = prev_month in monthly_rev or prev_month in monthly_exp
    notes_parts: list[str] = []
    if len(distinct_currencies) > 1:
        notes_parts.append(
            f"Multiple currencies recorded ({', '.join(distinct_currencies)}). "
            f"Totals reflect {currency} only; different currencies are not combined without conversion."
        )
    if len(all_months) < 2:
        notes_parts.append(
            "Only one month of financial activity is recorded so far; "
            "month-over-month trend comparisons require at least two months of records."
        )
    note: str | None = " ".join(notes_parts) if notes_parts else None

    return BusinessSummaryResponse(
        currency=currency,
        activity_count=len(items),
        has_data=True,
        total_revenue=float(total_rev),
        total_expenses=float(total_exp),
        net_balance=float(total_rev - total_exp),
        current_month_revenue=float(monthly_rev[cur_month]),
        current_month_expenses=float(monthly_exp[cur_month]),
        previous_month_revenue=float(monthly_rev[prev_month]),
        previous_month_expenses=float(monthly_exp[prev_month]),
        has_prior_month_data=has_prior_month,
        monthly_breakdown=monthly_breakdown,
        category_breakdown=category_breakdown,
        recent_activities=items[:15],
        insufficient_data_note=note,
    )


async def analyze_bi_question(
    db: Session,
    business_id: UUID,
    payload: BIAnalyzeRequest,
) -> BIAnalyzeResponse:
    summary = get_business_summary(
        db,
        business_id,
        start_date=payload.start_date,
        end_date=payload.end_date,
    )
    facts = {
        "currency": summary.currency,
        "activity_count": summary.activity_count,
        "total_revenue": summary.total_revenue,
        "total_expenses": summary.total_expenses,
        "net_balance": summary.net_balance,
        "current_month_revenue": summary.current_month_revenue,
        "current_month_expenses": summary.current_month_expenses,
        "previous_month_revenue": summary.previous_month_revenue,
        "previous_month_expenses": summary.previous_month_expenses,
        "has_prior_month_data": summary.has_prior_month_data,
        "top_categories": [c.model_dump() for c in summary.category_breakdown[:5]],
        "monthly_breakdown": [m.model_dump() for m in summary.monthly_breakdown[-6:]],
        "insufficient_data_note": summary.insufficient_data_note,
    }

    if not summary.has_data:
        return BIAnalyzeResponse(
            calculated_facts=facts,
            ai_interpretation=(
                "No financial records exist for the selected range. "
                "Add revenue or expense entries to analyze performance."
            ),
            is_ai_generated=True,
        )

    prompt = (
        f"User Question: {payload.question}\n"
        f"Verified Calculated Facts (MySQL 8):\n{json.dumps(facts, indent=2)}\n\n"
        "Answer the question using ONLY the verified facts above. "
        "Do not invent forecasts, percentages, or missing months."
    )
    try:
        provider = provider_manager.get_provider()
        if provider.is_available():
            res = await provider.generate(
                AIProviderGenerateRequest(
                    messages=[{"role": "user", "content": prompt}],
                    system_instruction=(
                        "You are the LifeOS Business Intelligence Agent. "
                        "Distinguish verified calculations from interpretation, and state clearly "
                        "when historical data is insufficient."
                    ),
                    max_tokens=350,
                )
            )
            if res.content and res.content.strip():
                return BIAnalyzeResponse(
                    calculated_facts=facts,
                    ai_interpretation=res.content.strip(),
                    is_ai_generated=True,
                )
    except Exception:
        pass

    return BIAnalyzeResponse(
        calculated_facts=facts,
        ai_interpretation=(
            f"Recorded totals ({summary.currency}): Revenue {summary.total_revenue:,.2f}, "
            f"Expenses {summary.total_expenses:,.2f}, Net Balance {summary.net_balance:,.2f} "
            f"across {summary.activity_count} activity record(s)."
            + (f" {summary.insufficient_data_note}" if summary.insufficient_data_note else "")
        ),
        is_ai_generated=True,
    )
