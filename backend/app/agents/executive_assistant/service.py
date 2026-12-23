from datetime import datetime, timezone
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.crm_bi import BusinessActivity
from app.models.workspace import Reminder, Task

PRIORITY_RANK = {"high": 0, "medium": 1, "low": 2}


def get_executive_snapshot(db: Session, *, business_id: UUID, limit: int = 25) -> dict:
    now = datetime.now(timezone.utc)

    tasks = list(
        db.execute(
            select(Task)
            .where(Task.business_id == business_id, Task.completed.is_(False))
            .limit(limit)
        )
        .scalars()
        .all()
    )

    overdue_tasks = [t for t in tasks if t.due_at is not None and t.due_at < now]
    prioritized_tasks = sorted(
        tasks,
        key=lambda t: (
            0 if (t.due_at is not None and t.due_at < now) else 1,
            PRIORITY_RANK.get(t.priority, 1),
            t.created_at,
        ),
    )

    reminders = list(
        db.execute(
            select(Reminder)
            .where(Reminder.business_id == business_id, Reminder.status == "pending")
            .order_by(Reminder.remind_at.asc())
            .limit(15)
        )
        .scalars()
        .all()
    )

    activities = list(
        db.execute(
            select(BusinessActivity)
            .where(BusinessActivity.business_id == business_id)
            .order_by(BusinessActivity.recorded_at.desc())
            .limit(10)
        )
        .scalars()
        .all()
    )

    return {
        "open_task_count": len(tasks),
        "overdue_task_count": len(overdue_tasks),
        "prioritized_tasks": [
            {
                "id": str(t.id),
                "title": t.title,
                "priority": t.priority,
                "due_label": t.due_label,
                "overdue": bool(t.due_at is not None and t.due_at < now),
                "category": t.category,
            }
            for t in prioritized_tasks
        ],
        "pending_reminders": [
            {
                "id": str(r.id),
                "title": r.title,
                "remind_at": r.remind_at.isoformat(),
            }
            for r in reminders
        ],
        "recent_activities": [
            {
                "id": str(a.id),
                "type": a.activity_type,
                "title": a.title,
                "amount": str(a.amount) if a.amount is not None else None,
                "currency": a.currency,
            }
            for a in activities
        ],
    }
