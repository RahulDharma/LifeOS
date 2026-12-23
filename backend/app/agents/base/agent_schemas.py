from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, Field

AgentOperationScope = Literal[
    "response_only",
    "internal_read",
    "internal_write",
    "external_action",
]

AgentExecutionStatus = Literal[
    "pending",
    "running",
    "completed",
    "partially_completed",
    "awaiting_approval",
    "unavailable",
    "failed",
]


class AgentMetadata(BaseModel):
    agent_id: str
    name: str
    description: str
    supported_intents: list[str]
    capabilities: list[str]
    requires_db: bool = True
    default_scope: AgentOperationScope = "internal_read"
    available: bool = True


class AgentInput(BaseModel):
    step_number: int = 1
    instruction: str = Field(..., min_length=1)
    intent: str = "general_question"
    operation_scope: AgentOperationScope = "internal_read"
    requires_approval: bool = False
    dependency_outputs: dict[int, dict[str, Any]] = Field(default_factory=dict)
    parameters: dict[str, Any] = Field(default_factory=dict)


class AgentProposedAction(BaseModel):
    action_type: str
    title: str
    description: str
    operation_scope: AgentOperationScope = "external_action"
    risk_level: Literal["low", "sensitive"] = "sensitive"
    requires_approval: bool = True


class AgentContextSummary(BaseModel):
    user_id: UUID
    business_id: UUID
    business_name: str
    role: str = "owner"
    can_approve_sensitive_actions: bool = True
