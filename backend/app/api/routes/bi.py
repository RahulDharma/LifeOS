from datetime import datetime
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_authorized_business, get_current_user
from app.db.session import get_db
from app.models.user import Business, User
from app.schemas.bi import (
    BIAnalyzeRequest,
    BIAnalyzeResponse,
    BusinessActivityCreateRequest,
    BusinessActivityResponse,
    BusinessActivityUpdateRequest,
    BusinessSummaryResponse,
)
from app.services.bi_service import (
    analyze_bi_question,
    create_activity,
    delete_activity,
    get_business_summary,
    list_activities,
    update_activity,
)

router = APIRouter(prefix="/bi", tags=["business-intelligence"])


@router.get("/activities", response_model=list[BusinessActivityResponse])
def read_bi_activities(
    activity_type: str | None = Query(default=None),
    category: str | None = Query(default=None),
    q: str | None = Query(default=None),
    start_date: datetime | None = Query(default=None),
    end_date: datetime | None = Query(default=None),
    sort_by: str = Query(default="date_desc"),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> list[BusinessActivityResponse]:
    return list_activities(
        db,
        business.id,
        activity_type=activity_type,
        category=category,
        q=q,
        start_date=start_date,
        end_date=end_date,
        sort_by=sort_by,
    )


@router.post(
    "/activities",
    response_model=BusinessActivityResponse,
    status_code=status.HTTP_201_CREATED,
)
def add_bi_activity(
    payload: BusinessActivityCreateRequest,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> BusinessActivityResponse:
    return create_activity(db, current_user.id, business.id, payload)


@router.put("/activities/{activity_id}", response_model=BusinessActivityResponse)
def edit_bi_activity(
    activity_id: UUID,
    payload: BusinessActivityUpdateRequest,
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> BusinessActivityResponse:
    updated = update_activity(db, business.id, activity_id, payload)
    if updated is None:
        raise HTTPException(status_code=404, detail="Business activity not found")
    return updated


@router.delete("/activities/{activity_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_bi_activity(
    activity_id: UUID,
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> Response:
    deleted = delete_activity(db, business.id, activity_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Business activity not found")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/summary", response_model=BusinessSummaryResponse)
def read_bi_summary(
    start_date: datetime | None = Query(default=None),
    end_date: datetime | None = Query(default=None),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> BusinessSummaryResponse:
    return get_business_summary(db, business.id, start_date=start_date, end_date=end_date)


@router.post("/analyze", response_model=BIAnalyzeResponse)
async def analyze_bi(
    payload: BIAnalyzeRequest,
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> BIAnalyzeResponse:
    return await analyze_bi_question(db, business.id, payload)
