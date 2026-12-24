from datetime import datetime, timezone
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.communications.adapters.base import BaseCommunicationAdapter
from app.communications.schemas import (
    SourceStatusInfo,
    UnifiedCommunicationDetail,
    UnifiedCommunicationItem,
)
from app.integrations.google_calendar_service import get_calendar_event_detail, list_calendar_events
from app.integrations.google_oauth import get_connection_status


def _parse_iso(raw: str) -> datetime:
    if not raw:
        return datetime.now(timezone.utc)
    try:
        dt = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            return dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except ValueError:
        return datetime.now(timezone.utc)


class CalendarContextAdapter(BaseCommunicationAdapter):
    source_name = "calendar_context"

    async def fetch_items(
        self,
        db: Session,
        *,
        user_id: UUID,
        business_id: UUID,
        limit: int = 15,
    ) -> tuple[list[UnifiedCommunicationItem], SourceStatusInfo]:
        conn = get_connection_status(
            db, user_id=user_id, business_id=business_id, provider="google_calendar"
        )
        if not conn.connected:
            return [], SourceStatusInfo(
                connected=False,
                status=conn.status,
                account_email=conn.account_email,
            )

        try:
            cal_res = await list_calendar_events(
                db,
                user_id=user_id,
                business_id=business_id,
                max_results=min(max(1, limit), 20),
            )
        except HTTPException as exc:
            return [], SourceStatusInfo(
                connected=True,
                status="error",
                account_email=conn.account_email,
                error=str(exc.detail),
            )
        except Exception as exc:
            return [], SourceStatusInfo(
                connected=True,
                status="error",
                account_email=conn.account_email,
                error=f"Calendar temporarily unavailable: {exc}",
            )

        items: list[UnifiedCommunicationItem] = []
        for ev in cal_res.events:
            attendee_emails = ", ".join(a.email for a in ev.attendees[:4])
            items.append(
                UnifiedCommunicationItem(
                    id=f"calendar:{ev.id}",
                    source="calendar_context",
                    record_type="meeting_context",
                    source_record_id=ev.id,
                    sender=conn.account_email or "Google Calendar",
                    recipient=attendee_emails,
                    title=f"Meeting Context: {ev.title}",
                    preview=f"{ev.start_time} · {ev.location or 'No location'}",
                    timestamp=_parse_iso(ev.start_time),
                    unread=False,
                    priority="high" if ev.has_conflict else "normal",
                    metadata={
                        "start_time": ev.start_time,
                        "end_time": ev.end_time,
                        "meet_link": ev.meet_link,
                        "has_conflict": ev.has_conflict,
                    },
                )
            )
        return items, SourceStatusInfo(
            connected=True,
            status="connected",
            account_email=conn.account_email,
        )

    async def fetch_detail(
        self,
        db: Session,
        *,
        user_id: UUID,
        business_id: UUID,
        source_record_id: str,
    ) -> UnifiedCommunicationDetail:
        ev = await get_calendar_event_detail(
            db,
            user_id=user_id,
            business_id=business_id,
            event_id=source_record_id,
        )
        attendee_emails = ", ".join(a.email for a in ev.attendees)
        return UnifiedCommunicationDetail(
            id=f"calendar:{ev.id}",
            source="calendar_context",
            record_type="meeting_context",
            source_record_id=ev.id,
            sender=ev.organizer_email or "Google Calendar",
            recipient=attendee_emails,
            title=f"Meeting Context: {ev.title}",
            preview=f"{ev.start_time} · {ev.location or 'No location'}",
            timestamp=_parse_iso(ev.start_time),
            unread=False,
            priority="high" if ev.has_conflict else "normal",
            body_text=ev.description or f"Scheduled meeting from {ev.start_time} to {ev.end_time}.",
            metadata={
                "start_time": ev.start_time,
                "end_time": ev.end_time,
                "meet_link": ev.meet_link,
                "html_link": ev.html_link,
            },
        )
