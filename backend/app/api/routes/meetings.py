from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile
from sqlalchemy.orm import Session

from app.api.deps import get_authorized_business, get_current_user
from app.db.session import get_db
from app.integrations.schemas import GmailDraftResponse
from app.meetings.schemas import (
    MeetingAnalysisRequest,
    MeetingAnalysisResponse,
    MeetingFollowupDraftRequest,
    MeetingHistoryItem,
    MeetingPrepResponse,
    MeetingTaskCreateRequest,
    MeetingTaskCreateResponse,
)
from app.meetings.service import extract_transcript_bytes, meeting_intelligence_service
from app.models.user import Business, User

router = APIRouter(prefix="/meetings", tags=["meetings"])


@router.get("/upcoming", response_model=list[dict])
async def list_upcoming_meetings_endpoint(
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> list[dict]:
    return await meeting_intelligence_service.list_upcoming_meetings(
        db, user_id=current_user.id, business_id=business.id
    )


@router.post("/{event_id}/prepare", response_model=MeetingPrepResponse)
async def prepare_meeting_endpoint(
    event_id: str,
    provider: str | None = Query(default=None),
    model: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> MeetingPrepResponse:
    return await meeting_intelligence_service.prepare_meeting(
        db,
        user_id=current_user.id,
        business_id=business.id,
        business_name=business.name,
        event_id=event_id,
        provider_name=provider,
        model_name=model,
    )


@router.post("/analyze", response_model=MeetingAnalysisResponse)
async def analyze_meeting_endpoint(
    payload: MeetingAnalysisRequest,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> MeetingAnalysisResponse:
    return await meeting_intelligence_service.analyze_transcript(
        db,
        user_id=current_user.id,
        business_id=business.id,
        business_name=business.name,
        meeting_title=payload.meeting_title,
        transcript_text=payload.transcript_text,
        event_id=payload.event_id,
        participants=payload.participants,
        provider_name=payload.provider,
        model_name=payload.model,
    )


@router.post("/analyze-upload", response_model=MeetingAnalysisResponse)
async def analyze_meeting_upload_endpoint(
    file: UploadFile = File(...),
    meeting_title: str = Form(default="Uploaded Meeting Transcript"),
    event_id: str | None = Form(default=None),
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> MeetingAnalysisResponse:
    raw = await file.read()
    text = extract_transcript_bytes(file.filename or "transcript.txt", raw)
    return await meeting_intelligence_service.analyze_transcript(
        db,
        user_id=current_user.id,
        business_id=business.id,
        business_name=business.name,
        meeting_title=meeting_title,
        transcript_text=text,
        event_id=event_id,
    )


@router.get("/history", response_model=list[MeetingHistoryItem])
def list_meeting_history_endpoint(
    limit: int = Query(default=20, ge=1, le=50),
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> list[MeetingHistoryItem]:
    return meeting_intelligence_service.list_history(
        db, user_id=current_user.id, business_id=business.id, limit=limit
    )


@router.get("/summaries/{analysis_id}", response_model=MeetingAnalysisResponse)
def get_meeting_summary_endpoint(
    analysis_id: UUID,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> MeetingAnalysisResponse:
    return meeting_intelligence_service.get_summary(
        db, user_id=current_user.id, business_id=business.id, analysis_id=analysis_id
    )


@router.post("/action-items/task", response_model=MeetingTaskCreateResponse)
def create_task_from_action_item_endpoint(
    payload: MeetingTaskCreateRequest,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> MeetingTaskCreateResponse:
    return meeting_intelligence_service.create_task_from_action_item(
        db, user_id=current_user.id, business_id=business.id, payload=payload
    )


@router.post("/followup-draft", response_model=GmailDraftResponse)
async def draft_meeting_followup_endpoint(
    payload: MeetingFollowupDraftRequest,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> GmailDraftResponse:
    return await meeting_intelligence_service.draft_followup_email(
        db,
        user_id=current_user.id,
        business_id=business.id,
        business_name=business.name,
        user_name=current_user.full_name,
        payload=payload,
    )
