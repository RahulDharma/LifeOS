from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.auth import BusinessCreateRequest, BusinessResponse
from app.services.auth_service import create_business_for_user, list_user_businesses

router = APIRouter(prefix="/businesses", tags=["businesses"])


@router.get("", response_model=list[BusinessResponse])
def get_my_businesses(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[BusinessResponse]:
    businesses = list_user_businesses(db, current_user.id)
    return [BusinessResponse.model_validate(b) for b in businesses]


@router.post("", response_model=BusinessResponse, status_code=status.HTTP_201_CREATED)
def create_business(
    payload: BusinessCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BusinessResponse:
    business = create_business_for_user(db, current_user, payload)
    return BusinessResponse.model_validate(business)
