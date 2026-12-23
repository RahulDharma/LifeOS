from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, Field

from app.agents.base.agent_result import AgentResult

IntentCategory = Literal[
    "general_question",
    "daily_briefing",
    "email_management",
    "calendar_management",
    "task_management",
    "task_prioritization",
    "customer_management",
    "business_analysis",
    "research",
    "marketing",
    "reminder_management",
    "multi_step_workflow",
    "unknown",
]

AgentName = Literal[
    "executive_assistant",
    "communication",
    "calendar_scheduler",
    "crm",
    "business_intelligence",
    "research",
    "marketing",
]

OperationScope = Literal[
    "response_only",
    "internal_read",
    "internal_write",
    "external_action",
]

ExecutionStatus = Literal[
    "analyzing",
    "planning",
    "routing",
    "running",
    "awaiting_approval",
    "partially_completed",
    "completed",
    "failed",
]

ApprovalStatus = Literal["not_required", "awaiting_approval", "pending", "approved", "rejected"]


class IntentClassificationOutput(BaseModel):
    intent: IntentCategory = "unknown"
    confidence: float = Field(default=0.75, ge=0.0, le=1.0)
    complexity: Literal["simple", "complex"] = "simple"
    requires_planning: bool = False
    explanation: str = "Understood user request."


class ExecutionPlanStep(BaseModel):
    step_number: int = Field(..., ge=1)
    title: str
    description: str
    assigned_agent: AgentName
    depends_on: list[int] = Field(default_factory=list)
    expected_output: str
    operation_scope: OperationScope = "internal_read"
    requires_approval: bool = False


class PlanningOutput(BaseModel):
    steps: list[ExecutionPlanStep] = Field(default_factory=list)


class ActionProposal(BaseModel):
    action_type: str
    title: str
    description: str
    assigned_agent: AgentName
    operation_scope: OperationScope
    risk_level: Literal["low", "sensitive"] = "sensitive"
    requires_approval: bool = True
    status: Literal["proposed", "awaiting_approval"] = "proposed"


class OrchestratorRunRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=4000)
    conversation_id: UUID | None = None
    provider: str | None = None
    model: str | None = None


class OrchestratorRunResponse(BaseModel):
    execution_id: UUID
    conversation_id: UUID
    message_id: UUID
    intent: IntentCategory
    intent_confidence: float
    intent_explanation: str
    complexity: Literal["simple", "complex"]
    requires_planning: bool
    execution_plan: list[ExecutionPlanStep]
    agent_results: list[AgentResult] = Field(default_factory=list)
    selected_agents: list[AgentName]
    operation_scope: OperationScope
    action_proposals: list[ActionProposal]
    approval_required: bool
    approval_status: ApprovalStatus
    execution_status: ExecutionStatus
    final_response: str
    provider: str
    model: str
    error_message: str | None = None


class ExecutionLogResponse(BaseModel):
    id: UUID
    user_id: UUID
    business_id: UUID
    conversation_id: UUID | None = None
    agent_name: str
    intent: str
    status: str
    selected_agents: list[str] | None = None
    execution_plan: list[dict[str, Any]] | None = None
    agent_results: list[dict[str, Any]] | None = None
    approval_status: str
    provider: str | None = None
    model: str | None = None
    input_summary: str | None = None
    output_summary: str | None = None
    error_message: str | None = None
    duration_ms: int | None = None
    created_at: datetime
    completed_at: datetime | None = None

    model_config = {"from_attributes": True}


class ApprovalRecordResponse(BaseModel):
    id: UUID
    user_id: UUID
    business_id: UUID
    agent_name: str
    action_type: str
    risk_level: str
    summary: str
    payload_json: dict[str, Any] | None = None
    status: str
    created_at: datetime
    decided_at: datetime | None = None

    model_config = {"from_attributes": True}
