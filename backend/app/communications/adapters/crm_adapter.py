from datetime import timezone
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.communications.adapters.base import BaseCommunicationAdapter
from app.communications.adapters.gmail_adapter import heuristic_priority
from app.communications.schemas import (
    CustomerAssociation,
    SourceStatusInfo,
    UnifiedCommunicationDetail,
    UnifiedCommunicationItem,
)
from app.models.crm_bi import Customer, CustomerInteraction


def _to_utc(dt):
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


class CRMCommunicationAdapter(BaseCommunicationAdapter):
    source_name = "crm"

    async def fetch_items(
        self,
        db: Session,
        *,
        user_id: UUID,
        business_id: UUID,
        limit: int = 30,
    ) -> tuple[list[UnifiedCommunicationItem], SourceStatusInfo]:
        _ = user_id
        rows = db.execute(
            select(CustomerInteraction, Customer)
            .join(Customer, CustomerInteraction.customer_id == Customer.id)
            .where(CustomerInteraction.business_id == business_id)
            .order_by(desc(CustomerInteraction.occurred_at))
            .limit(min(max(1, limit), 50))
        ).all()

        items: list[UnifiedCommunicationItem] = []
        for inter, cust in rows:
            title = f"{inter.channel.title()} interaction · {cust.name}"
            preview = inter.summary[:220]
            has_next = bool(inter.next_step and inter.next_step.strip())
            prio = heuristic_priority(title, f"{inter.summary} {inter.next_step or ''}", has_next)
            items.append(
                UnifiedCommunicationItem(
                    id=f"crm:{inter.id}",
                    source="crm",
                    record_type="interaction",
                    source_record_id=str(inter.id),
                    sender=cust.name,
                    recipient=cust.company or "LifeOS CRM",
                    title=title,
                    preview=preview,
                    timestamp=_to_utc(inter.occurred_at),
                    unread=has_next,
                    priority=prio,
                    customer=CustomerAssociation(
                        customer_id=str(cust.id),
                        name=cust.name,
                        email=cust.email,
                        company=cust.company,
                        stage=cust.stage,
                    ),
                    metadata={
                        "channel": inter.channel,
                        "next_step": inter.next_step,
                    },
                )
            )
        return items, SourceStatusInfo(connected=True, status="connected")

    async def fetch_detail(
        self,
        db: Session,
        *,
        user_id: UUID,
        business_id: UUID,
        source_record_id: str,
    ) -> UnifiedCommunicationDetail:
        _ = user_id
        try:
            inter_uuid = UUID(source_record_id)
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid CRM interaction ID.",
            ) from exc

        row = db.execute(
            select(CustomerInteraction, Customer)
            .join(Customer, CustomerInteraction.customer_id == Customer.id)
            .where(
                CustomerInteraction.id == inter_uuid,
                CustomerInteraction.business_id == business_id,
            )
        ).first()
        if row is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="CRM interaction not found.",
            )
        inter, cust = row
        title = f"{inter.channel.title()} interaction · {cust.name}"
        has_next = bool(inter.next_step and inter.next_step.strip())
        body = inter.summary
        if inter.next_step:
            body += f"\n\nNext Step: {inter.next_step}"
        return UnifiedCommunicationDetail(
            id=f"crm:{inter.id}",
            source="crm",
            record_type="interaction",
            source_record_id=str(inter.id),
            sender=cust.name,
            recipient=cust.company or "LifeOS CRM",
            title=title,
            preview=inter.summary[:220],
            timestamp=_to_utc(inter.occurred_at),
            unread=has_next,
            priority=heuristic_priority(title, body, has_next),
            customer=CustomerAssociation(
                customer_id=str(cust.id),
                name=cust.name,
                email=cust.email,
                company=cust.company,
                stage=cust.stage,
            ),
            body_text=body,
            metadata={"channel": inter.channel, "next_step": inter.next_step},
        )
