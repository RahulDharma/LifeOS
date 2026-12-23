from datetime import datetime
from urllib.parse import urlencode

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session

from app.api.deps import get_authorized_business, get_current_user
from app.core.config import settings
from app.db.session import get_db
from app.integrations.gmail_service import get_message_detail, list_messages
from app.integrations.google_calendar_service import (
    get_calendar_event_detail,
    list_calendar_events,
)
from app.integrations.google_oauth import (
    build_authorization_url,
    disconnect_gmail,
    disconnect_google_integration,
    get_connection_status,
    handle_oauth_callback,
)
from app.integrations.schemas import (
    CalendarEventDetailResponse,
    CalendarEventListResponse,
    GmailMessageDetailResponse,
    GmailMessageListResponse,
    GoogleConnectionStatusResponse,
    GoogleConnectResponse,
)
from app.models.user import Business, User

router = APIRouter(prefix="/integrations", tags=["integrations"])


@router.get("/google/connect", response_model=GoogleConnectResponse)
def google_connect(
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
) -> GoogleConnectResponse:
    auth_url, state = build_authorization_url(
        user_id=current_user.id,
        business_id=business.id,
        provider="gmail",
    )
    return GoogleConnectResponse(authorization_url=auth_url, state=state)


@router.get("/google/callback")
async def google_callback(
    code: str | None = Query(default=None),
    state: str | None = Query(default=None),
    error: str | None = Query(default=None),
    format: str | None = Query(default=None),
    db: Session = Depends(get_db),
):
    frontend_url = settings.frontend_base_url.rstrip("/")

    if error:
        if format == "json":
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"OAuth error: {error}")
        return RedirectResponse(url=f"{frontend_url}/?{urlencode({'gmail': 'error', 'reason': error})}")

    if not code or not state:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Missing OAuth code or state parameter.",
        )

    record = await handle_oauth_callback(db, code=code, state=state)
    if format == "json":
        return GoogleConnectionStatusResponse(
            provider=record.provider,
            connected=True,
            status=record.status,
            account_email=record.account_email,
            scopes=list(record.scopes or []),
            expires_at=record.expires_at,
        )

    param_key = "calendar" if record.provider == "google_calendar" else "gmail"
    return RedirectResponse(
        url=f"{frontend_url}/?{urlencode({param_key: 'connected', 'email': record.account_email or ''})}"
    )


@router.get("/google/status", response_model=GoogleConnectionStatusResponse)
def google_status(
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> GoogleConnectionStatusResponse:
    return get_connection_status(
        db,
        user_id=current_user.id,
        business_id=business.id,
        provider="gmail",
    )


@router.delete("/google/disconnect", response_model=GoogleConnectionStatusResponse)
async def google_disconnect(
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> GoogleConnectionStatusResponse:
    return await disconnect_gmail(db, user_id=current_user.id, business_id=business.id)


@router.get("/gmail/messages", response_model=GmailMessageListResponse)
async def gmail_list_messages(
    max_results: int = Query(default=15, ge=1, le=50),
    page_token: str | None = Query(default=None),
    q: str | None = Query(default=None),
    unread_only: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> GmailMessageListResponse:
    return await list_messages(
        db,
        user_id=current_user.id,
        business_id=business.id,
        max_results=max_results,
        page_token=page_token,
        query=q,
        unread_only=unread_only,
    )


@router.get("/gmail/messages/{message_id}", response_model=GmailMessageDetailResponse)
async def gmail_get_message(
    message_id: str,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> GmailMessageDetailResponse:
    return await get_message_detail(
        db,
        user_id=current_user.id,
        business_id=business.id,
        message_id=message_id,
    )


# Phase 6 Step 2: Google Calendar (Read-Only)


@router.get("/google/calendar/connect", response_model=GoogleConnectResponse)
def google_calendar_connect(
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
) -> GoogleConnectResponse:
    auth_url, state = build_authorization_url(
        user_id=current_user.id,
        business_id=business.id,
        provider="google_calendar",
    )
    return GoogleConnectResponse(authorization_url=auth_url, state=state)


@router.get("/google/calendar/status", response_model=GoogleConnectionStatusResponse)
def google_calendar_status(
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> GoogleConnectionStatusResponse:
    return get_connection_status(
        db,
        user_id=current_user.id,
        business_id=business.id,
        provider="google_calendar",
    )


@router.delete("/google/calendar/disconnect", response_model=GoogleConnectionStatusResponse)
async def google_calendar_disconnect(
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> GoogleConnectionStatusResponse:
    return await disconnect_google_integration(
        db,
        user_id=current_user.id,
        business_id=business.id,
        provider="google_calendar",
    )


@router.get("/google/calendar/events", response_model=CalendarEventListResponse)
async def google_calendar_list_events(
    today_only: bool = Query(default=False),
    time_min: datetime | None = Query(default=None),
    time_max: datetime | None = Query(default=None),
    max_results: int = Query(default=20, ge=1, le=50),
    page_token: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> CalendarEventListResponse:
    return await list_calendar_events(
        db,
        user_id=current_user.id,
        business_id=business.id,
        today_only=today_only,
        time_min=time_min,
        time_max=time_max,
        max_results=max_results,
        page_token=page_token,
    )


@router.get("/google/calendar/events/{event_id}", response_model=CalendarEventDetailResponse)
async def google_calendar_get_event(
    event_id: str,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> CalendarEventDetailResponse:
    return await get_calendar_event_detail(
        db,
        user_id=current_user.id,
        business_id=business.id,
        event_id=event_id,
    )
