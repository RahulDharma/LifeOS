from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_authorized_business, get_current_user
from app.automation.schemas import (
    AutomationApprovalDecisionRequest,
    AutomationApprovalDecisionResponse,
    AutomationRunRequest,
    WorkflowTemplateInfo,
)
from app.automation.service import automation_engine_service
from app.db.session import get_db
from app.models.user import Business, User
from app.orchestration.schemas import (
    ApprovalRecordResponse,
    ExecutionLogResponse,
    OrchestratorRunResponse,
)
from app.orchestration.services.approval_service import list_approvals
from app.orchestration.services.execution_service import get_execution_by_id, list_executions

router = APIRouter(prefix="/automations", tags=["automations"])


@router.get("/templates", response_model=list[WorkflowTemplateInfo])
def list_workflow_templates_endpoint(
    current_user: User = Depends(get_current_user),
) -> list[WorkflowTemplateInfo]:
    _ = current_user
    return automation_engine_service.list_templates()


@router.post("/run", response_model=OrchestratorRunResponse)
async def run_automation_endpoint(
    payload: AutomationRunRequest,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> OrchestratorRunResponse:
    return await automation_engine_service.run_automation(
        db=db,
        user=current_user,
        business=business,
        payload=payload,
    )


@router.get("/executions", response_model=list[ExecutionLogResponse])
def list_automation_executions_endpoint(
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
def get_automation_execution_endpoint(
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
def list_automation_approvals_endpoint(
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


@router.post("/approvals/{approval_id}/approve", response_model=AutomationApprovalDecisionResponse)
async def approve_automation_action_endpoint(
    approval_id: UUID,
    payload: AutomationApprovalDecisionRequest,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> AutomationApprovalDecisionResponse:
    return await automation_engine_service.approve_action(
        db=db,
        user_id=current_user.id,
        business_id=business.id,
        approval_id=approval_id,
        action_hash=payload.action_hash,
    )


@router.post("/approvals/{approval_id}/reject", response_model=AutomationApprovalDecisionResponse)
def reject_automation_action_endpoint(
    approval_id: UUID,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> AutomationApprovalDecisionResponse:
    return automation_engine_service.reject_action(
        db=db,
        user_id=current_user.id,
        business_id=business.id,
        approval_id=approval_id,
    )
