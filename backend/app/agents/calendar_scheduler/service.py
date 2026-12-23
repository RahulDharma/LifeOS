from datetime import datetime, timedelta, timezone
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.integrations.google_calendar_service import list_calendar_events
from app.integrations.google_oauth import get_connection_status
from app.models.workspace import CalendarEvent


def analyze_calendar(db: Session, *, business_id: UUID, days_ahead: int = 7) -> dict:
    """Analyze local LifeOS CalendarEvent records."""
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


async def analyze_calendar_for_agent(
    db: Session,
    *,
    user_id: UUID,
    business_id: UUID,
    today_only: bool = False,
    days_ahead: int = 7,
) -> dict:
    """Use connected Google Calendar when authorized; otherwise fall back to local CalendarEvent."""
    conn_status = get_connection_status(
        db,
        user_id=user_id,
        business_id=business_id,
        provider="google_calendar",
    )
    if not conn_status.connected:
        return analyze_calendar(db, business_id=business_id, days_ahead=days_ahead)

    now = datetime.now(timezone.utc)
    cal_resp = await list_calendar_events(
        db,
        user_id=user_id,
        business_id=business_id,
        today_only=today_only,
        time_min=now if not today_only else None,
        time_max=(now + timedelta(days=days_ahead)) if not today_only else None,
        max_results=25,
    )

    return {
        "google_calendar_connected": True,
        "account_email": conn_status.account_email,
        "time_zone": cal_resp.time_zone,
        "event_count": len(cal_resp.events),
        "conflict_count": cal_resp.conflict_count,
        "events": [
            {
                "id": e.id,
                "title": e.title,
                "start_at": e.start_time,
                "end_at": e.end_time,
                "location": e.location,
                "status": e.status,
                "has_conflict": e.has_conflict,
            }
            for e in cal_resp.events
        ],
        "conflicts": [c.model_dump() for c in cal_resp.conflicts],
    }
