from datetime import datetime, timedelta, timezone
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.workspace import CalendarEvent


def analyze_calendar(db: Session, *, business_id: UUID, days_ahead: int = 7) -> dict:
    now = datetime.now(timezone.utc)
    horizon = now + timedelta(days=days_ahead)

    events = list(
        db.execute(
            select(CalendarEvent)
            .where(
                CalendarEvent.business_id == business_id,
                CalendarEvent.status != "cancelled",
                CalendarEvent.end_at >= now,
                CalendarEvent.start_at <= horizon,
            )
            .order_by(CalendarEvent.start_at.asc())
            .limit(50)
        )
        .scalars()
        .all()
    )

    conflicts: list[dict] = []
    for i in range(len(events)):
        for j in range(i + 1, len(events)):
            a, b = events[i], events[j]
            if b.start_at < a.end_at:
                conflicts.append({
                    "event_a": {"id": str(a.id), "title": a.title, "start": a.start_at.isoformat(), "end": a.end_at.isoformat()},
                    "event_b": {"id": str(b.id), "title": b.title, "start": b.start_at.isoformat(), "end": b.end_at.isoformat()},
                })

    return {
        "google_calendar_connected": False,
        "event_count": len(events),
        "conflict_count": len(conflicts),
        "events": [
            {
                "id": str(e.id),
                "title": e.title,
                "start_at": e.start_at.isoformat(),
                "end_at": e.end_at.isoformat(),
                "location": e.location,
                "status": e.status,
            }
            for e in events
        ],
        "conflicts": conflicts,
    }
