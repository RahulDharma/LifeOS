from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_authorized_business, get_current_user
from app.db.session import get_db
from app.models.user import Business, User
from app.schemas.crm import (
    CustomerCreateRequest,
    CustomerDetailResponse,
    CustomerInsightsResponse,
    CustomerInteractionCreateRequest,
    CustomerInteractionResponse,
    CustomerSummaryResponse,
    CustomerUpdateRequest,
)
from app.services.crm_service import (
    create_customer,
    create_customer_interaction,
    delete_customer,
    generate_customer_insights,
    get_customer_detail,
    list_customers,
    update_customer,
)

router = APIRouter(prefix="/customers", tags=["customers"])


@router.get("", response_model=list[CustomerSummaryResponse])
def read_customers(
    q: str | None = Query(default=None),
    status_filter: str = Query(default="all", alias="status"),
    sort_by: str = Query(default="created"),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> list[CustomerSummaryResponse]:
    return list_customers(
        db,
        business.id,
        q=q,
        status_filter=status_filter,
        sort_by=sort_by,
    )


@router.post("", response_model=CustomerSummaryResponse, status_code=status.HTTP_201_CREATED)
def add_customer(
    payload: CustomerCreateRequest,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> CustomerSummaryResponse:
    return create_customer(db, current_user.id, business.id, payload)


@router.get("/{customer_id}", response_model=CustomerDetailResponse)
def read_customer_detail(
    customer_id: UUID,
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> CustomerDetailResponse:
    detail = get_customer_detail(db, business.id, customer_id)
    if detail is None:
        raise HTTPException(status_code=404, detail="Customer not found")
    return detail


@router.put("/{customer_id}", response_model=CustomerSummaryResponse)
def edit_customer(
    customer_id: UUID,
    payload: CustomerUpdateRequest,
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> CustomerSummaryResponse:
    updated = update_customer(db, business.id, customer_id, payload)
    if updated is None:
        raise HTTPException(status_code=404, detail="Customer not found")
    return updated


@router.delete("/{customer_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_customer(
    customer_id: UUID,
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> Response:
    deleted = delete_customer(db, business.id, customer_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Customer not found")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/{customer_id}/interactions",
    response_model=CustomerInteractionResponse,
    status_code=status.HTTP_201_CREATED,
)
def add_customer_interaction(
    customer_id: UUID,
    payload: CustomerInteractionCreateRequest,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> CustomerInteractionResponse:
    created = create_customer_interaction(
        db, current_user.id, business.id, customer_id, payload
    )
    if created is None:
        raise HTTPException(status_code=404, detail="Customer not found")
    return created


@router.post("/{customer_id}/insights", response_model=CustomerInsightsResponse)
async def read_customer_insights(
    customer_id: UUID,
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> CustomerInsightsResponse:
    insights = await generate_customer_insights(db, business.id, customer_id)
    if insights is None:
        raise HTTPException(status_code=404, detail="Customer not found")
    return insights
