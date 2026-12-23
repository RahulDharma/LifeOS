from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.models.governance import ApprovalRequest


def create_approval_requests(
    db: Session,
    *,
    user_id: UUID,
    business_id: UUID,
    execution_id: UUID,
    proposals: list[dict],
) -> list[ApprovalRequest]:
    """Persist pending ApprovalRequest records for sensitive proposed actions (never auto-approved)."""
    created: list[ApprovalRequest] = []
    for proposal in proposals:
        if not proposal.get("requires_approval"):
            continue
        record = ApprovalRequest(
            user_id=user_id,
            business_id=business_id,
            agent_name=str(proposal.get("assigned_agent", "executive_assistant")),
            action_type=str(proposal.get("action_type", "external_action")),
            risk_level=str(proposal.get("risk_level", "sensitive")),
            summary=f"{proposal.get('title', 'Proposed action')}: {proposal.get('description', '')}".strip(),
            payload_json={
                "execution_id": str(execution_id),
                "operation_scope": proposal.get("operation_scope"),
                "proposal": proposal,
            },
            status="pending",
        )
        db.add(record)
        created.append(record)
    return created


def list_approvals(
    db: Session,
    *,
    user_id: UUID,
    business_id: UUID,
    limit: int = 20,
    offset: int = 0,
) -> list[ApprovalRequest]:
    return list(
        db.execute(
            select(ApprovalRequest)
            .where(
                ApprovalRequest.user_id == user_id,
                ApprovalRequest.business_id == business_id,
            )
            .order_by(desc(ApprovalRequest.created_at))
            .offset(offset)
            .limit(limit)
        )
        .scalars()
        .all()
    )


def get_approval_by_id(
    db: Session,
    *,
    approval_id: UUID,
    user_id: UUID,
    business_id: UUID,
) -> ApprovalRequest:
    record = db.execute(
        select(ApprovalRequest).where(
            ApprovalRequest.id == approval_id,
            ApprovalRequest.user_id == user_id,
            ApprovalRequest.business_id == business_id,
        )
    ).scalar_one_or_none()
    if record is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Approval request not found",
        )
    return record
