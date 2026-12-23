from typing import Any

from pydantic import BaseModel, Field

from app.agents.base.agent_schemas import (
    AgentExecutionStatus,
    AgentOperationScope,
    AgentProposedAction,
)


class AgentResult(BaseModel):
    agent_id: str
    agent_name: str
    step_number: int = 1
    status: AgentExecutionStatus = "completed"
    operation_scope: AgentOperationScope = "internal_read"
    summary: str
    data: dict[str, Any] = Field(default_factory=dict)
    proposed_actions: list[AgentProposedAction] = Field(default_factory=list)
    approval_required: bool = False
    error_message: str | None = None
    duration_ms: int = 0
