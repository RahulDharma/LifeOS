from datetime import datetime, timedelta, timezone
from uuid import UUID

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.models.crm_bi import Customer, CustomerInteraction


def get_crm_followup_report(
    db: Session,
    *,
    business_id: UUID,
    stale_days: int = 7,
    limit: int = 25,
) -> dict:
    now = datetime.now(timezone.utc)
    cutoff = now - timedelta(days=stale_days)

    customers = list(
        db.execute(
            select(Customer)
            .where(Customer.business_id == business_id, Customer.status == "active")
            .order_by(desc(Customer.updated_at))
            .limit(limit)
        )
        .scalars()
        .all()
    )

    followup_candidates: list[dict] = []
    customer_summaries: list[dict] = []

    for cust in customers:
        latest_interaction = (
            db.execute(
                select(CustomerInteraction)
                .where(
                    CustomerInteraction.customer_id == cust.id,
                    CustomerInteraction.business_id == business_id,
                )
                .order_by(desc(CustomerInteraction.occurred_at))
                .limit(1)
            )
            .scalars()
            .first()
        )
        needs_followup = latest_interaction is None or latest_interaction.occurred_at < cutoff
        item = {
            "id": str(cust.id),
            "name": cust.name,
            "company": cust.company,
            "stage": cust.stage,
            "last_contact": latest_interaction.occurred_at.isoformat() if latest_interaction else None,
            "last_summary": latest_interaction.summary if latest_interaction else None,
            "next_step": latest_interaction.next_step if latest_interaction else "Initial outreach",
            "needs_followup": needs_followup,
        }
        customer_summaries.append(item)
        if needs_followup:
            followup_candidates.append(item)

    return {
        "total_active_customers": len(customers),
        "followup_needed_count": len(followup_candidates),
        "followup_candidates": followup_candidates,
        "customers": customer_summaries,
    }
