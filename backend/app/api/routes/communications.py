from datetime import datetime

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_authorized_business, get_current_user
from app.communications.schemas import (
    CommunicationAnalyzeResponse,
    CommunicationBriefingResponse,
    CommunicationFollowupDraftRequest,
    CommunicationListResponse,
    CommunicationReminderCreateRequest,
    CommunicationReminderResponse,
    CommunicationSummaryResponse,
    CommunicationTaskCreateRequest,
    CommunicationTaskResponse,
    UnifiedCommunicationDetail,
)
from app.communications.service import unified_communication_service
from app.db.session import get_db
from app.integrations.schemas import GmailDraftResponse
from app.models.user import Business, User

router = APIRouter(prefix="/communications", tags=["communications"])


@router.get("", response_model=CommunicationListResponse)
async def list_communications_endpoint(
    source: str | None = Query(default=None),
    tab: str = Query(default="all", pattern="^(all|email|customer)$"),
    unread_only: bool = Query(default=False),
    needs_reply: bool = Query(default=False),
    followup_due: bool = Query(default=False),
    overdue_only: bool = Query(default=False),
    priority: str | None = Query(default=None, pattern="^(critical|high|normal|low)$"),
    q: str | None = Query(default=None, max_length=200),
    date_from: datetime | None = Query(default=None),
    date_to: datetime | None = Query(default=None),
    group_threads: bool = Query(default=True),
    sort_by: str = Query(default="timestamp", pattern="^(timestamp|priority)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> CommunicationListResponse:
    return await unified_communication_service.list_communications(
        db,
        user_id=current_user.id,
        business_id=business.id,
        source=source,
        tab=tab,
        unread_only=unread_only,
        needs_reply=needs_reply,
        followup_due=followup_due,
        overdue_only=overdue_only,
        priority=priority,
        q=q,
        date_from=date_from,
        date_to=date_to,
        group_threads=group_threads,
        sort_by=sort_by,
        page=page,
        page_size=page_size,
    )


@router.get("/summary", response_model=CommunicationSummaryResponse)
async def get_communications_summary_endpoint(
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> CommunicationSummaryResponse:
    return await unified_communication_service.get_summary(
        db, user_id=current_user.id, business_id=business.id
    )


@router.get("/priority", response_model=CommunicationListResponse)
async def get_priority_communications_endpoint(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> CommunicationListResponse:
    return await unified_communication_service.list_communications(
        db,
        user_id=current_user.id,
        business_id=business.id,
        sort_by="priority",
        page=page,
        page_size=page_size,
    )


@router.get("/briefing", response_model=CommunicationBriefingResponse)
async def get_communications_briefing_endpoint(
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> CommunicationBriefingResponse:
    return await unified_communication_service.generate_briefing(
        db,
        user_id=current_user.id,
        business_id=business.id,
        business_name=business.name,
    )


@router.post("/prioritize", response_model=CommunicationListResponse)
async def prioritize_communications_endpoint(
    provider: str | None = Query(default=None),
    model: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> CommunicationListResponse:
    return await unified_communication_service.prioritize_communications(
        db,
        user_id=current_user.id,
        business_id=business.id,
        business_name=business.name,
        provider_name=provider,
        model_name=model,
    )


@router.get("/{communication_id}", response_model=UnifiedCommunicationDetail)
async def get_communication_detail_endpoint(
    communication_id: str,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> UnifiedCommunicationDetail:
    return await unified_communication_service.get_detail(
        db,
        user_id=current_user.id,
        business_id=business.id,
        communication_id=communication_id,
    )


@router.post("/{communication_id}/analyze", response_model=CommunicationAnalyzeResponse)
async def analyze_communication_endpoint(
    communication_id: str,
    provider: str | None = Query(default=None),
    model: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> CommunicationAnalyzeResponse:
    return await unified_communication_service.analyze_communication(
        db,
        user_id=current_user.id,
        business_id=business.id,
        business_name=business.name,
        communication_id=communication_id,
        provider_name=provider,
        model_name=model,
    )


@router.post("/{communication_id}/task", response_model=CommunicationTaskResponse)
async def create_task_from_communication_endpoint(
    communication_id: str,
    payload: CommunicationTaskCreateRequest,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> CommunicationTaskResponse:
    return await unified_communication_service.create_task_from_communication(
        db,
        user_id=current_user.id,
        business_id=business.id,
        communication_id=communication_id,
        payload=payload,
    )


@router.post("/{communication_id}/reminder", response_model=CommunicationReminderResponse)
async def create_reminder_from_communication_endpoint(
    communication_id: str,
    payload: CommunicationReminderCreateRequest,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> CommunicationReminderResponse:
    return await unified_communication_service.create_reminder_from_communication(
        db,
        user_id=current_user.id,
        business_id=business.id,
        communication_id=communication_id,
        payload=payload,
    )


@router.post("/{communication_id}/followup-draft", response_model=GmailDraftResponse)
async def draft_followup_from_communication_endpoint(
    communication_id: str,
    payload: CommunicationFollowupDraftRequest,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> GmailDraftResponse:
    return await unified_communication_service.draft_followup(
        db,
        user_id=current_user.id,
        business_id=business.id,
        business_name=business.name,
        user_name=current_user.full_name,
        communication_id=communication_id,
        payload=payload,
    )
