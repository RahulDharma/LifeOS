from datetime import datetime, timedelta, timezone
from uuid import UUID, uuid4
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

import httpx
from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.integrations.gmail_service import validate_email_list
from app.integrations.google_oauth import get_valid_access_token
from app.integrations.schemas import (
    CalendarAttendee,
    CalendarConflictPair,
    CalendarEventDetailResponse,
    CalendarEventListResponse,
    CalendarSlotSuggestion,
    GoogleCalendarEventSummary,
)
from app.models.governance import ConnectedIntegration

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


def extract_meet_conference(item: dict) -> tuple[str | None, str | None, str | None]:
    """Extract (meet_link, conference_status, conference_id) from a Google Calendar event."""
    conf = item.get("conferenceData") or {}
    conf_id = conf.get("conferenceId")
    create_req = conf.get("createRequest") or {}
    status_code = (create_req.get("status") or {}).get("statusCode")

    meet_link: str | None = item.get("hangoutLink")
    if not meet_link:
        for ep in conf.get("entryPoints") or []:
            if ep.get("entryPointType") == "video" and ep.get("uri"):
                meet_link = str(ep["uri"])
                break
    if meet_link and not status_code:
        status_code = "success"
    return meet_link, status_code, conf_id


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

    meet_link, conference_status, conference_id = extract_meet_conference(item)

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
        meet_link=meet_link,
        conference_status=conference_status,
        conference_id=conference_id,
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
        etag=item.get("etag"),
    )


def has_calendar_events_scope(db: Session, *, user_id: UUID, business_id: UUID) -> bool:
    record = db.execute(
        select(ConnectedIntegration).where(
            ConnectedIntegration.user_id == user_id,
            ConnectedIntegration.business_id == business_id,
            ConnectedIntegration.provider == "google_calendar",
            ConnectedIntegration.status == "connected",
        )
    ).scalar_one_or_none()
    if record is None:
        return False
    return "https://www.googleapis.com/auth/calendar.events" in list(record.scopes or [])


def validate_timezone_and_range(
    start_iso: str, end_iso: str, time_zone: str
) -> tuple[datetime, datetime, str]:
    try:
        tz = ZoneInfo(time_zone.strip() or "UTC")
    except ZoneInfoNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid time zone: {time_zone}",
        ) from exc
    s_dt = _parse_iso_dt(start_iso)
    e_dt = _parse_iso_dt(end_iso)
    if s_dt is None or e_dt is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid ISO-8601 start_time or end_time.",
        )
    if e_dt <= s_dt:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="end_time must be after start_time.",
        )
    return s_dt, e_dt, tz.key


async def check_time_slot_conflicts(
    db: Session,
    *,
    user_id: UUID,
    business_id: UUID,
    start_dt: datetime,
    end_dt: datetime,
    time_zone: str = "UTC",
    exclude_event_id: str | None = None,
) -> tuple[list[GoogleCalendarEventSummary], list[CalendarSlotSuggestion]]:
    """Check overlapping Google Calendar events and suggest up to 3 free alternative slots."""
    window_min = start_dt - timedelta(hours=2)
    window_max = end_dt + timedelta(hours=8)
    cal_resp = await list_calendar_events(
        db,
        user_id=user_id,
        business_id=business_id,
        time_min=window_min,
        time_max=window_max,
        max_results=30,
    )
    overlapping: list[GoogleCalendarEventSummary] = []
    busy_ranges: list[tuple[datetime, datetime]] = []
    for ev in cal_resp.events:
        if exclude_event_id and ev.id == exclude_event_id:
            continue
        if ev.all_day or ev.status == "cancelled":
            continue
        s_b = _parse_iso_dt(ev.start_time)
        e_b = _parse_iso_dt(ev.end_time)
        if s_b is None or e_b is None:
            continue
        busy_ranges.append((s_b, e_b))
        if start_dt < e_b and s_b < end_dt:
            ev.has_conflict = True
            overlapping.append(ev)

    duration = end_dt - start_dt
    suggestions: list[CalendarSlotSuggestion] = []
    candidate_start = end_dt
    for _ in range(16):
        if len(suggestions) >= 3:
            break
        candidate_end = candidate_start + duration
        if not any(candidate_start < b_end and b_start < candidate_end for b_start, b_end in busy_ranges):
            suggestions.append(
                CalendarSlotSuggestion(
                    start_time=candidate_start.isoformat(),
                    end_time=candidate_end.isoformat(),
                    time_zone=time_zone,
                )
            )
            candidate_start = candidate_end + timedelta(minutes=15)
        else:
            candidate_start = candidate_start + timedelta(minutes=30)

    return overlapping, suggestions


def _handle_calendar_write_error(resp: httpx.Response, action: str) -> None:
    if resp.status_code == 401:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google Calendar authorization expired or revoked. Please reconnect.",
        )
    if resp.status_code == 403:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Missing calendar.events write permission. Please click Enable Calendar Management.",
        )
    if resp.status_code == 404:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Google Calendar event not found.",
        )
    if resp.status_code == 412:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Calendar event was modified concurrently on Google Calendar.",
        )
    if resp.status_code == 429:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Google Calendar rate limit exceeded. Please try again shortly.",
        )
    if resp.status_code >= 400:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Google Calendar API error ({resp.status_code}) while {action}.",
        )


async def create_calendar_event(
    db: Session,
    *,
    user_id: UUID,
    business_id: UUID,
    title: str,
    description: str,
    start_time: str,
    end_time: str,
    time_zone: str = "UTC",
    location: str = "",
    attendees: list[str] | None = None,
    add_meeting_link: bool = False,
    reminder_minutes: int | None = 15,
) -> dict:
    if not has_calendar_events_scope(db, user_id=user_id, business_id=business_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Calendar management permission (calendar.events) is not granted.",
        )
    access_token = await get_valid_access_token(
        db, user_id=user_id, business_id=business_id, provider="google_calendar"
    )
    clean_attendees = validate_email_list(attendees or [])
    body: dict = {
        "summary": title.strip(),
        "description": description.strip(),
        "location": location.strip(),
        "start": {"dateTime": start_time, "timeZone": time_zone},
        "end": {"dateTime": end_time, "timeZone": time_zone},
    }
    if clean_attendees:
        body["attendees"] = [{"email": addr} for addr in clean_attendees]
    if reminder_minutes is not None:
        body["reminders"] = {
            "useDefault": False,
            "overrides": [{"method": "popup", "minutes": reminder_minutes}],
        }
    params: dict[str, str | int] = {}
    if clean_attendees:
        params["sendUpdates"] = "all"
    if add_meeting_link:
        params["conferenceDataVersion"] = 1
        body["conferenceData"] = {
            "createRequest": {
                "requestId": uuid4().hex,
                "conferenceSolutionKey": {"type": "hangoutsMeet"},
            }
        }

    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.post(
            CALENDAR_EVENTS_URL,
            headers={"Authorization": f"Bearer {access_token}"},
            params=params,
            json=body,
        )
    _handle_calendar_write_error(resp, "creating event")
    return resp.json()


async def update_calendar_event(
    db: Session,
    *,
    user_id: UUID,
    business_id: UUID,
    event_id: str,
    patch_fields: dict,
    send_updates: str = "all",
    expected_etag: str | None = None,
    add_meeting_link: bool = False,
) -> dict:
    if not has_calendar_events_scope(db, user_id=user_id, business_id=business_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Calendar management permission (calendar.events) is not granted.",
        )
    access_token = await get_valid_access_token(
        db, user_id=user_id, business_id=business_id, provider="google_calendar"
    )
    headers = {"Authorization": f"Bearer {access_token}"}
    if expected_etag:
        headers["If-Match"] = expected_etag

    params: dict[str, str | int] = {"sendUpdates": send_updates}
    body = dict(patch_fields)
    if add_meeting_link:
        params["conferenceDataVersion"] = 1
        body["conferenceData"] = {
            "createRequest": {
                "requestId": uuid4().hex,
                "conferenceSolutionKey": {"type": "hangoutsMeet"},
            }
        }

    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.patch(
            f"{CALENDAR_EVENTS_URL}/{event_id}",
            headers=headers,
            params=params,
            json=body,
        )
    _handle_calendar_write_error(resp, "updating event")
    return resp.json()


async def cancel_calendar_event(
    db: Session,
    *,
    user_id: UUID,
    business_id: UUID,
    event_id: str,
    send_updates: str = "all",
    expected_etag: str | None = None,
) -> None:
    if not has_calendar_events_scope(db, user_id=user_id, business_id=business_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Calendar management permission (calendar.events) is not granted.",
        )
    access_token = await get_valid_access_token(
        db, user_id=user_id, business_id=business_id, provider="google_calendar"
    )
    headers = {"Authorization": f"Bearer {access_token}"}
    if expected_etag:
        headers["If-Match"] = expected_etag

    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.delete(
            f"{CALENDAR_EVENTS_URL}/{event_id}",
            headers=headers,
            params={"sendUpdates": send_updates},
        )
    _handle_calendar_write_error(resp, "cancelling event")
