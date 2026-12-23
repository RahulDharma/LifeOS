from datetime import datetime, timedelta, timezone
from uuid import UUID

import httpx
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.integrations.google_oauth import get_valid_access_token
from app.integrations.schemas import (
    CalendarAttendee,
    CalendarConflictPair,
    CalendarEventDetailResponse,
    CalendarEventListResponse,
    GoogleCalendarEventSummary,
)

CALENDAR_EVENTS_URL = "https://www.googleapis.com/calendar/v3/calendars/primary/events"


def _parse_iso_dt(value: str | None) -> datetime | None:
    if not value:
        return None
    normalized = value.replace("Z", "+00:00")
    try:
        dt = datetime.fromisoformat(normalized)
        if dt.tzinfo is None:
            return dt.replace(tzinfo=timezone.utc)
        return dt
    except ValueError:
        return None


def _parse_event_summary(item: dict, default_tz: str | None = None) -> GoogleCalendarEventSummary:
    start_obj = item.get("start") or {}
    end_obj = item.get("end") or {}
    all_day = "date" in start_obj and "dateTime" not in start_obj
    start_str = start_obj.get("dateTime") or start_obj.get("date") or ""
    end_str = end_obj.get("dateTime") or end_obj.get("date") or ""
    tz = start_obj.get("timeZone") or default_tz

    attendees = [
        CalendarAttendee(
            email=str(a.get("email", "")),
            display_name=a.get("displayName"),
            response_status=a.get("responseStatus"),
        )
        for a in (item.get("attendees") or [])
        if a.get("email")
    ]

    return GoogleCalendarEventSummary(
        id=str(item.get("id", "")),
        title=str(item.get("summary") or "(Untitled event)"),
        start_time=start_str,
        end_time=end_str,
        time_zone=tz,
        all_day=all_day,
        location=str(item.get("location") or ""),
        status=str(item.get("status") or "confirmed"),
        attendees=attendees,
        has_conflict=False,
    )


def detect_schedule_conflicts(
    events: list[GoogleCalendarEventSummary],
) -> list[CalendarConflictPair]:
    """Detect overlapping timed events and mark has_conflict on affected summaries."""
    conflicts: list[CalendarConflictPair] = []
    parsed_ranges: list[tuple[int, datetime | None, datetime | None]] = []
    for idx, ev in enumerate(events):
        if ev.all_day or ev.status == "cancelled":
            parsed_ranges.append((idx, None, None))
        else:
            parsed_ranges.append((idx, _parse_iso_dt(ev.start_time), _parse_iso_dt(ev.end_time)))

    for i in range(len(events)):
        _, s_a, e_a = parsed_ranges[i]
        if s_a is None or e_a is None:
            continue
        for j in range(i + 1, len(events)):
            _, s_b, e_b = parsed_ranges[j]
            if s_b is None or e_b is None:
                continue
            if s_a < e_b and s_b < e_a:
                events[i].has_conflict = True
                events[j].has_conflict = True
                conflicts.append(
                    CalendarConflictPair(
                        event_a_id=events[i].id,
                        event_a_title=events[i].title,
                        event_b_id=events[j].id,
                        event_b_title=events[j].title,
                    )
                )
    return conflicts


async def list_calendar_events(
    db: Session,
    *,
    user_id: UUID,
    business_id: UUID,
    today_only: bool = False,
    time_min: datetime | None = None,
    time_max: datetime | None = None,
    max_results: int = 20,
    page_token: str | None = None,
) -> CalendarEventListResponse:
    access_token = await get_valid_access_token(
        db,
        user_id=user_id,
        business_id=business_id,
        provider="google_calendar",
    )
    headers = {"Authorization": f"Bearer {access_token}"}

    now = datetime.now(timezone.utc)
    if today_only:
        start_of_day = now.replace(hour=0, minute=0, second=0, microsecond=0)
        end_of_day = start_of_day + timedelta(days=1)
        effective_min = start_of_day
        effective_max = end_of_day
    else:
        effective_min = time_min or now
        effective_max = time_max

    params: dict[str, str | int] = {
        "singleEvents": "true",
        "orderBy": "startTime",
        "maxResults": max_results,
        "timeMin": effective_min.isoformat(),
    }
    if effective_max is not None:
        params["timeMax"] = effective_max.isoformat()
    if page_token:
        params["pageToken"] = page_token

    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.get(CALENDAR_EVENTS_URL, headers=headers, params=params)

    if resp.status_code == 401:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google Calendar authorization expired or revoked. Please reconnect.",
        )
    if resp.status_code >= 400:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Failed to retrieve Google Calendar events.",
        )

    data = resp.json()
    default_tz = data.get("timeZone")
    summaries = [
        _parse_event_summary(item, default_tz=default_tz)
        for item in (data.get("items") or [])
    ]
    conflicts = detect_schedule_conflicts(summaries)

    return CalendarEventListResponse(
        events=summaries,
        conflicts=conflicts,
        conflict_count=len(conflicts),
        next_page_token=data.get("nextPageToken"),
        time_zone=default_tz,
    )


async def get_calendar_event_detail(
    db: Session,
    *,
    user_id: UUID,
    business_id: UUID,
    event_id: str,
) -> CalendarEventDetailResponse:
    access_token = await get_valid_access_token(
        db,
        user_id=user_id,
        business_id=business_id,
        provider="google_calendar",
    )
    headers = {"Authorization": f"Bearer {access_token}"}

    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.get(f"{CALENDAR_EVENTS_URL}/{event_id}", headers=headers)

    if resp.status_code == 404:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Calendar event not found")
    if resp.status_code == 401:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google Calendar authorization expired or revoked. Please reconnect.",
        )
    if resp.status_code >= 400:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Failed to retrieve Google Calendar event details.",
        )

    item = resp.json()
    summary = _parse_event_summary(item)
    organizer = item.get("organizer") or {}
    return CalendarEventDetailResponse(
        **summary.model_dump(),
        description=str(item.get("description") or ""),
        organizer_email=organizer.get("email"),
        html_link=item.get("htmlLink"),
    )
