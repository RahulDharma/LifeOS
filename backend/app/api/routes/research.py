from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_authorized_business, get_current_user
from app.db.session import get_db
from app.models.user import Business, User
from app.research.research_service import research_service
from app.research.schemas import (
    ResearchReportCreateRequest,
    ResearchReportResponse,
    SearchRequest,
    SearchResponse,
)

router = APIRouter(prefix="/research", tags=["research"])


@router.post("/search", response_model=SearchResponse)
async def search_web_endpoint(
    payload: SearchRequest,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
) -> SearchResponse:
    _ = current_user, business
    return await research_service.search_web(payload)


@router.post("/report", response_model=ResearchReportResponse)
async def create_research_report_endpoint(
    payload: ResearchReportCreateRequest,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> ResearchReportResponse:
    return await research_service.generate_report(
        db=db,
        user_id=current_user.id,
        business_id=business.id,
        business_name=business.name,
        business_industry=business.industry,
        request=payload,
    )


@router.get("/history", response_model=list[ResearchReportResponse])
def list_research_history_endpoint(
    limit: int = Query(default=20, ge=1, le=50),
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> list[ResearchReportResponse]:
    return research_service.list_reports(
        db,
        user_id=current_user.id,
        business_id=business.id,
        limit=limit,
    )


@router.get("/reports/{report_id}", response_model=ResearchReportResponse)
def get_research_report_endpoint(
    report_id: UUID,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> ResearchReportResponse:
    report = research_service.get_report(
        db,
        user_id=current_user.id,
        business_id=business.id,
        report_id=report_id,
    )
    if report is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Research report not found.",
        )
    return report
