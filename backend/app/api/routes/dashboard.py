from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_authorized_business, get_current_user
from app.db.session import get_db
from app.models.user import Business, User
from app.schemas.briefing import (
    BriefingLength,
    BriefingPreferences,
    ExecutiveBriefingResponse,
)
from app.schemas.dashboard import (
    DashboardOverviewResponse,
    ReminderCreateRequest,
    ReminderItem,
    ReminderUpdateRequest,
    TaskCreateRequest,
    TaskItem,
    TaskToggleRequest,
    TaskUpdateRequest,
)
from app.services.briefing_service import (
    generate_executive_briefing,
    get_briefing_preferences,
    save_briefing_preferences,
)
from app.services.dashboard_service import (
    create_reminder,
    create_task,
    delete_reminder,
    delete_task,
    get_dashboard_overview,
    list_business_tasks,
    list_reminders,
    toggle_task,
    update_reminder,
    update_task,
)

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/overview", response_model=DashboardOverviewResponse)
async def read_dashboard_overview(
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> DashboardOverviewResponse:
    return await get_dashboard_overview(db, current_user, business)


@router.get("/tasks", response_model=list[TaskItem])
def read_dashboard_tasks(
    status_filter: str = Query(default="all", alias="status"),
    q: str | None = Query(default=None),
    sort_by: str = Query(default="created"),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> list[TaskItem]:
    return list_business_tasks(
        db,
        business.id,
        status_filter=status_filter,
        search=q,
        sort_by=sort_by,
    )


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
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> TaskItem:
    updated = toggle_task(db, business.id, task_id, payload.completed, user_id=current_user.id)
    if updated is None:
        raise HTTPException(status_code=404, detail="Task not found")
    return updated


@router.put("/tasks/{task_id}", response_model=TaskItem)
def edit_dashboard_task(
    task_id: UUID,
    payload: TaskUpdateRequest,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> TaskItem:
    updated = update_task(db, business.id, current_user.id, task_id, payload)
    if updated is None:
        raise HTTPException(status_code=404, detail="Task not found")
    return updated


@router.delete("/tasks/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_dashboard_task(
    task_id: UUID,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> Response:
    deleted = delete_task(db, business.id, current_user.id, task_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Task not found")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/reminders", response_model=list[ReminderItem])
def read_dashboard_reminders(
    status_filter: str = Query(default="all", alias="status"),
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> list[ReminderItem]:
    return list_reminders(db, current_user.id, business.id, status_filter=status_filter)


@router.post("/reminders", response_model=ReminderItem, status_code=201)
def add_dashboard_reminder(
    payload: ReminderCreateRequest,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> ReminderItem:
    return create_reminder(db, current_user.id, business.id, payload)


@router.patch("/reminders/{reminder_id}", response_model=ReminderItem)
def edit_dashboard_reminder(
    reminder_id: UUID,
    payload: ReminderUpdateRequest,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> ReminderItem:
    updated = update_reminder(db, current_user.id, business.id, reminder_id, payload)
    if updated is None:
        raise HTTPException(status_code=404, detail="Reminder not found")
    return updated


@router.delete("/reminders/{reminder_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_dashboard_reminder(
    reminder_id: UUID,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> Response:
    deleted = delete_reminder(db, current_user.id, business.id, reminder_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Reminder not found")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/briefing", response_model=ExecutiveBriefingResponse)
async def read_executive_briefing(
    length: BriefingLength | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> ExecutiveBriefingResponse:
    return await generate_executive_briefing(
        db,
        current_user,
        business,
        length_override=length,
    )


@router.get("/briefing/preferences", response_model=BriefingPreferences)
def read_briefing_preferences(
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> BriefingPreferences:
    return get_briefing_preferences(db, current_user.id, business.id)


@router.put("/briefing/preferences", response_model=BriefingPreferences)
def update_briefing_preferences(
    payload: BriefingPreferences,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> BriefingPreferences:
    return save_briefing_preferences(db, current_user.id, business.id, payload)
