from datetime import datetime
from urllib.parse import urlencode
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session

from app.api.deps import get_authorized_business, get_current_user
from app.core.config import settings
from app.db.session import get_db
from app.integrations.gmail_send_service import (
    approve_and_send_email,
    create_send_approval_request,
    generate_email_draft,
    reject_send_approval,
)
from app.integrations.gmail_service import get_message_detail, list_messages
from app.integrations.google_calendar_approval_service import (
    approve_and_execute_calendar,
    get_calendar_approval_status,
    reject_calendar_approval,
    request_cancel_calendar_approval,
    request_create_calendar_approval,
    request_update_calendar_approval,
    run_ai_schedule_assistant,
)
from app.integrations.google_calendar_service import (
    get_calendar_event_detail,
    list_calendar_events,
)
from app.integrations.google_contacts_service import (
    get_google_contact_detail,
    list_google_contacts,
    search_google_contacts,
)
from app.integrations.google_drive_service import (
    analyze_drive_document,
    get_drive_file_content,
    get_drive_file_metadata,
    list_drive_files,
)
from app.integrations.google_oauth import (
    build_authorization_url,
    disconnect_gmail,
    disconnect_google_integration,
    get_connection_status,
    handle_oauth_callback,
)
from app.integrations.schemas import (
    CalendarAIScheduleRequest,
    CalendarAIScheduleResponse,
    CalendarApprovalActionPayload,
    CalendarApprovalResponse,
    CalendarEventCancelPayload,
    CalendarEventCreatePayload,
    CalendarEventDetailResponse,
    CalendarEventListResponse,
    CalendarEventUpdatePayload,
    DriveAnalyzeRequest,
    DriveAnalyzeResponse,
    DriveFileContentResponse,
    DriveFileDetailResponse,
    DriveFileListResponse,
    GmailApproveSendPayload,
    GmailDraftRequest,
    GmailDraftResponse,
    GmailMessageDetailResponse,
    GmailMessageListResponse,
    GmailSendApprovalResponse,
    GmailSendRequestPayload,
    GoogleConnectionStatusResponse,
    GoogleContactDetailResponse,
    GoogleContactListResponse,
    GoogleConnectResponse,
)
from app.models.user import Business, User

router = APIRouter(prefix="/integrations", tags=["integrations"])


@router.get("/google/connect", response_model=GoogleConnectResponse)
def google_connect(
    include_send: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
) -> GoogleConnectResponse:
    auth_url, state = build_authorization_url(
        user_id=current_user.id,
        business_id=business.id,
        provider="gmail",
        include_send=include_send,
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

    if record.provider == "google_calendar":
        param_key = "calendar"
    elif record.provider == "google_drive":
        param_key = "drive"
    elif record.provider == "google_contacts":
        param_key = "contacts"
    else:
        param_key = "gmail"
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


@router.post("/gmail/draft", response_model=GmailDraftResponse)
async def gmail_draft_email(
    payload: GmailDraftRequest,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> GmailDraftResponse:
    return await generate_email_draft(
        db,
        user_id=current_user.id,
        business_id=business.id,
        business_name=business.name,
        user_name=current_user.full_name,
        payload=payload,
    )


@router.post("/gmail/send/request", response_model=GmailSendApprovalResponse)
def gmail_request_send_approval(
    payload: GmailSendRequestPayload,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> GmailSendApprovalResponse:
    return create_send_approval_request(
        db,
        user_id=current_user.id,
        business_id=business.id,
        payload=payload,
    )


@router.post("/gmail/send/approvals/{approval_id}/approve", response_model=GmailSendApprovalResponse)
async def gmail_approve_and_send(
    approval_id: UUID,
    payload: GmailApproveSendPayload,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> GmailSendApprovalResponse:
    return await approve_and_send_email(
        db,
        user_id=current_user.id,
        business_id=business.id,
        approval_id=approval_id,
        payload=payload,
    )


@router.post("/gmail/send/approvals/{approval_id}/reject", response_model=GmailSendApprovalResponse)
def gmail_reject_send(
    approval_id: UUID,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> GmailSendApprovalResponse:
    return reject_send_approval(
        db,
        user_id=current_user.id,
        business_id=business.id,
        approval_id=approval_id,
    )


# Phase 6 Step 2: Google Calendar (Read-Only)


@router.get("/google/calendar/connect", response_model=GoogleConnectResponse)
def google_calendar_connect(
    include_events: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
) -> GoogleConnectResponse:
    auth_url, state = build_authorization_url(
        user_id=current_user.id,
        business_id=business.id,
        provider="google_calendar",
        include_calendar_events=include_events,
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


@router.post("/google/calendar/ai-schedule", response_model=CalendarAIScheduleResponse)
async def google_calendar_ai_schedule(
    payload: CalendarAIScheduleRequest,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> CalendarAIScheduleResponse:
    return await run_ai_schedule_assistant(
        db,
        user_id=current_user.id,
        business_id=business.id,
        payload=payload,
    )


@router.post("/google/calendar/events/request-create", response_model=CalendarApprovalResponse)
async def google_calendar_request_create(
    payload: CalendarEventCreatePayload,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> CalendarApprovalResponse:
    return await request_create_calendar_approval(
        db,
        user_id=current_user.id,
        business_id=business.id,
        payload=payload,
    )


@router.post("/google/calendar/events/{event_id}/request-update", response_model=CalendarApprovalResponse)
async def google_calendar_request_update(
    event_id: str,
    payload: CalendarEventUpdatePayload,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> CalendarApprovalResponse:
    return await request_update_calendar_approval(
        db,
        user_id=current_user.id,
        business_id=business.id,
        event_id=event_id,
        payload=payload,
    )


@router.post("/google/calendar/events/{event_id}/request-cancel", response_model=CalendarApprovalResponse)
async def google_calendar_request_cancel(
    event_id: str,
    payload: CalendarEventCancelPayload,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> CalendarApprovalResponse:
    return await request_cancel_calendar_approval(
        db,
        user_id=current_user.id,
        business_id=business.id,
        event_id=event_id,
        send_updates=payload.send_updates,
        reason=payload.reason,
    )


@router.get("/google/calendar/approvals/{approval_id}", response_model=CalendarApprovalResponse)
def google_calendar_get_approval(
    approval_id: UUID,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> CalendarApprovalResponse:
    return get_calendar_approval_status(
        db,
        user_id=current_user.id,
        business_id=business.id,
        approval_id=approval_id,
    )


@router.post("/google/calendar/approvals/{approval_id}/approve", response_model=CalendarApprovalResponse)
async def google_calendar_approve_action(
    approval_id: UUID,
    payload: CalendarApprovalActionPayload,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> CalendarApprovalResponse:
    return await approve_and_execute_calendar(
        db,
        user_id=current_user.id,
        business_id=business.id,
        approval_id=approval_id,
        payload=payload,
    )


@router.post("/google/calendar/approvals/{approval_id}/reject", response_model=CalendarApprovalResponse)
def google_calendar_reject_action(
    approval_id: UUID,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> CalendarApprovalResponse:
    return reject_calendar_approval(
        db,
        user_id=current_user.id,
        business_id=business.id,
        approval_id=approval_id,
    )


# Phase 6 Step 4: Google Drive (Read-Only)


@router.get("/google/drive/connect", response_model=GoogleConnectResponse)
def google_drive_connect(
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
) -> GoogleConnectResponse:
    auth_url, state = build_authorization_url(
        user_id=current_user.id,
        business_id=business.id,
        provider="google_drive",
    )
    return GoogleConnectResponse(authorization_url=auth_url, state=state)


@router.get("/google/drive/status", response_model=GoogleConnectionStatusResponse)
def google_drive_status(
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> GoogleConnectionStatusResponse:
    return get_connection_status(
        db,
        user_id=current_user.id,
        business_id=business.id,
        provider="google_drive",
    )


@router.delete("/google/drive/disconnect", response_model=GoogleConnectionStatusResponse)
async def google_drive_disconnect(
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> GoogleConnectionStatusResponse:
    return await disconnect_google_integration(
        db,
        user_id=current_user.id,
        business_id=business.id,
        provider="google_drive",
    )


@router.get("/google/drive/files", response_model=DriveFileListResponse)
async def google_drive_list_files(
    q: str | None = Query(default=None),
    mime_type: str | None = Query(default=None),
    folder_id: str | None = Query(default=None),
    page_size: int = Query(default=20, ge=1, le=50),
    page_token: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> DriveFileListResponse:
    return await list_drive_files(
        db,
        user_id=current_user.id,
        business_id=business.id,
        q=q,
        mime_type=mime_type,
        folder_id=folder_id,
        page_size=page_size,
        page_token=page_token,
    )


@router.get("/google/drive/files/{file_id}", response_model=DriveFileDetailResponse)
async def google_drive_get_file(
    file_id: str,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> DriveFileDetailResponse:
    return await get_drive_file_metadata(
        db,
        user_id=current_user.id,
        business_id=business.id,
        file_id=file_id,
    )


@router.get("/google/drive/files/{file_id}/content", response_model=DriveFileContentResponse)
async def google_drive_get_file_content(
    file_id: str,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> DriveFileContentResponse:
    return await get_drive_file_content(
        db,
        user_id=current_user.id,
        business_id=business.id,
        file_id=file_id,
    )


@router.post("/google/drive/files/{file_id}/analyze", response_model=DriveAnalyzeResponse)
async def google_drive_analyze_file(
    file_id: str,
    payload: DriveAnalyzeRequest,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> DriveAnalyzeResponse:
    return await analyze_drive_document(
        db,
        user_id=current_user.id,
        business_id=business.id,
        file_id=file_id,
        mode=payload.mode,
        question=payload.question,
        provider_name=payload.provider,
        model_name=payload.model,
    )


# Phase 6 Step 7: Google Contacts (Read-Only)


@router.get("/google/contacts/connect", response_model=GoogleConnectResponse)
def google_contacts_connect(
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
) -> GoogleConnectResponse:
    auth_url, state = build_authorization_url(
        user_id=current_user.id,
        business_id=business.id,
        provider="google_contacts",
    )
    return GoogleConnectResponse(authorization_url=auth_url, state=state)


@router.get("/google/contacts/status", response_model=GoogleConnectionStatusResponse)
def google_contacts_status(
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> GoogleConnectionStatusResponse:
    return get_connection_status(
        db,
        user_id=current_user.id,
        business_id=business.id,
        provider="google_contacts",
    )


@router.delete("/google/contacts/disconnect", response_model=GoogleConnectionStatusResponse)
async def google_contacts_disconnect(
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> GoogleConnectionStatusResponse:
    return await disconnect_google_integration(
        db,
        user_id=current_user.id,
        business_id=business.id,
        provider="google_contacts",
    )


@router.get("/google/contacts", response_model=GoogleContactListResponse)
async def google_contacts_list(
    page_size: int = Query(default=25, ge=1, le=50),
    page_token: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> GoogleContactListResponse:
    return await list_google_contacts(
        db,
        user_id=current_user.id,
        business_id=business.id,
        page_size=page_size,
        page_token=page_token,
    )


@router.get("/google/contacts/search", response_model=GoogleContactListResponse)
async def google_contacts_search(
    q: str = Query(default="", max_length=200),
    page_size: int = Query(default=20, ge=1, le=30),
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> GoogleContactListResponse:
    return await search_google_contacts(
        db,
        user_id=current_user.id,
        business_id=business.id,
        query=q,
        page_size=page_size,
    )


@router.get("/google/contacts/{resource_name:path}", response_model=GoogleContactDetailResponse)
async def google_contacts_detail(
    resource_name: str,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> GoogleContactDetailResponse:
    return await get_google_contact_detail(
        db,
        user_id=current_user.id,
        business_id=business.id,
        resource_name=resource_name,
    )
