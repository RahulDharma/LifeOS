from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_authorized_business, get_current_user
from app.db.session import get_db
from app.models.user import Business, User
from app.orchestration.schemas import (
    ApprovalRecordResponse,
    ExecutionLogResponse,
    OrchestratorRunRequest,
    OrchestratorRunResponse,
)
from app.orchestration.services.approval_service import get_approval_by_id, list_approvals
from app.orchestration.services.execution_service import get_execution_by_id, list_executions
from app.orchestration.services.orchestrator_service import orchestrator_service

router = APIRouter(prefix="/orchestrator", tags=["orchestrator"])


@router.post("/run", response_model=OrchestratorRunResponse)
async def run_orchestrator(
    payload: OrchestratorRunRequest,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> OrchestratorRunResponse:
    return await orchestrator_service.run(
        db=db,
        user=current_user,
        business=business,
        message=payload.message,
        conversation_id=payload.conversation_id,
        provider=payload.provider,
        model=payload.model,
    )


@router.get("/executions", response_model=list[ExecutionLogResponse])
def get_executions(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> list[ExecutionLogResponse]:
    rows = list_executions(
        db,
        user_id=current_user.id,
        business_id=business.id,
        limit=limit,
        offset=offset,
    )
    return [ExecutionLogResponse.model_validate(r) for r in rows]


@router.get("/executions/{execution_id}", response_model=ExecutionLogResponse)
def get_execution_detail(
    execution_id: UUID,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> ExecutionLogResponse:
    row = get_execution_by_id(
        db,
        execution_id=execution_id,
        user_id=current_user.id,
        business_id=business.id,
    )
    return ExecutionLogResponse.model_validate(row)


@router.get("/approvals", response_model=list[ApprovalRecordResponse])
def get_approvals(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> list[ApprovalRecordResponse]:
    rows = list_approvals(
        db,
        user_id=current_user.id,
        business_id=business.id,
        limit=limit,
        offset=offset,
    )
    return [ApprovalRecordResponse.model_validate(r) for r in rows]


@router.get("/approvals/{approval_id}", response_model=ApprovalRecordResponse)
def get_approval_detail(
    approval_id: UUID,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> ApprovalRecordResponse:
    row = get_approval_by_id(
        db,
        approval_id=approval_id,
        user_id=current_user.id,
        business_id=business.id,
    )
    return ApprovalRecordResponse.model_validate(row)
