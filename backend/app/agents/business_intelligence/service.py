from decimal import Decimal
from uuid import UUID

from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from app.models.crm_bi import BusinessActivity
from app.models.workspace import Task


def compute_business_metrics(db: Session, *, business_id: UUID, currency: str = "USD") -> dict:
    activities = list(
        db.execute(
            select(BusinessActivity)
            .where(BusinessActivity.business_id == business_id)
            .order_by(desc(BusinessActivity.recorded_at))
            .limit(50)
        )
        .scalars()
        .all()
    )

    revenue_total = Decimal("0.00")
    expense_total = Decimal("0.00")
    has_revenue = False
    has_expenses = False

    for act in activities:
        if act.amount is None:
            continue
        if act.activity_type == "revenue":
            revenue_total += act.amount
            has_revenue = True
        elif act.activity_type == "expense":
            expense_total += act.amount
            has_expenses = True

    open_tasks = db.execute(
        select(func.count(Task.id)).where(Task.business_id == business_id, Task.completed.is_(False))
    ).scalar_one()
    completed_tasks = db.execute(
        select(func.count(Task.id)).where(Task.business_id == business_id, Task.completed.is_(True))
    ).scalar_one()

    missing_data: list[str] = []
    if not activities:
        missing_data.append("No business_activities records found")
    if not has_revenue:
        missing_data.append("No revenue records found")
    if not has_expenses:
        missing_data.append("No expense records found")

    return {
        "currency": currency,
        "activity_count": len(activities),
        "has_financial_data": has_revenue or has_expenses,
        "revenue_total": str(revenue_total) if has_revenue else None,
        "expense_total": str(expense_total) if has_expenses else None,
        "net_total": str(revenue_total - expense_total) if (has_revenue and has_expenses) else None,
        "open_tasks": int(open_tasks or 0),
        "completed_tasks": int(completed_tasks or 0),
        "missing_data": missing_data,
        "recent_activities": [
            {
                "type": a.activity_type,
                "title": a.title,
                "amount": str(a.amount) if a.amount is not None else None,
                "recorded_at": a.recorded_at.isoformat(),
            }
            for a in activities[:10]
        ],
    }
