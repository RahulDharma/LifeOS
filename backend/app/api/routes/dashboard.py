from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.deps import get_authorized_business, get_current_user
from app.db.session import get_db
from app.models.user import Business, User
from app.schemas.dashboard import (
    DashboardOverviewResponse,
    TaskCreateRequest,
    TaskItem,
    TaskToggleRequest,
)
from app.services.dashboard_service import (
    create_task,
    get_dashboard_overview,
    list_business_tasks,
    toggle_task,
)

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/overview", response_model=DashboardOverviewResponse)
def read_dashboard_overview(
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> DashboardOverviewResponse:
    return get_dashboard_overview(db, current_user, business)


@router.get("/tasks", response_model=list[TaskItem])
def read_dashboard_tasks(
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> list[TaskItem]:
    return list_business_tasks(db, business.id)


@router.post("/tasks", response_model=TaskItem, status_code=201)
def add_dashboard_task(
    payload: TaskCreateRequest,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> TaskItem:
    return create_task(db, current_user.id, business.id, payload)


@router.patch("/tasks/{task_id}", response_model=TaskItem)
def update_dashboard_task(
    task_id: UUID,
    payload: TaskToggleRequest,
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> TaskItem:
    updated = toggle_task(db, business.id, task_id, payload.completed)
    if updated is None:
        raise HTTPException(status_code=404, detail="Task not found")
    return updated
