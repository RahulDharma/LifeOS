from datetime import datetime, timezone
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.models.governance import AgentExecutionLog


def create_execution_log(
    db: Session,
    *,
    execution_id: UUID,
    user_id: UUID,
    business_id: UUID,
    conversation_id: UUID,
    user_message: str,
    intent: str,
    status_value: str,
    selected_agents: list[str],
    execution_plan: list[dict],
    agent_results: list[dict] | None = None,
    approval_status: str,
    provider: str,
    model: str,
    output_summary: str,
    error_message: str | None,
    duration_ms: int,
) -> AgentExecutionLog:
    primary_agent = selected_agents[0] if selected_agents else "executive_assistant"
    record = AgentExecutionLog(
        id=execution_id,
        user_id=user_id,
        business_id=business_id,
        conversation_id=conversation_id,
        agent_name=primary_agent,
        intent=intent,
        status=status_value,
        selected_agents=selected_agents,
        execution_plan=execution_plan,
        agent_results=agent_results,
        approval_status=approval_status,
        provider=provider,
        model=model,
        input_summary=user_message[:1000],
        output_summary=output_summary[:2000],
        error_message=error_message,
        duration_ms=duration_ms,
        completed_at=datetime.now(timezone.utc),
    )
    db.add(record)
    return record


def list_executions(
    db: Session,
    *,
    user_id: UUID,
    business_id: UUID,
    limit: int = 20,
    offset: int = 0,
) -> list[AgentExecutionLog]:
    return list(
        db.execute(
            select(AgentExecutionLog)
            .where(
                AgentExecutionLog.user_id == user_id,
                AgentExecutionLog.business_id == business_id,
            )
            .order_by(desc(AgentExecutionLog.created_at))
            .offset(offset)
            .limit(limit)
        )
        .scalars()
        .all()
    )


def get_execution_by_id(
    db: Session,
    *,
    execution_id: UUID,
    user_id: UUID,
    business_id: UUID,
) -> AgentExecutionLog:
    record = db.execute(
        select(AgentExecutionLog).where(
            AgentExecutionLog.id == execution_id,
            AgentExecutionLog.user_id == user_id,
            AgentExecutionLog.business_id == business_id,
        )
    ).scalar_one_or_none()
    if record is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Execution log not found",
        )
    return record
