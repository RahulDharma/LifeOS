from typing import Any, TypedDict


class OrchestratorState(TypedDict, total=False):
    user_id: str
    business_id: str
    conversation_id: str
    execution_id: str
    user_message: str
    user_name: str
    business_name: str
    conversation_history: list[dict[str, str]]

    intent: str
    intent_confidence: float
    intent_explanation: str
    complexity: str  # "simple" | "complex"
    requires_planning: bool

    execution_plan: list[dict[str, Any]]
    agent_results: list[dict[str, Any]]
    current_step: int
    selected_agents: list[str]
    operation_scope: str

    action_proposals: list[dict[str, Any]]
    approval_required: bool
    approval_status: str  # "not_required" | "awaiting_approval"
    execution_status: str  # "analyzing" | "planning" | "routing" | "awaiting_approval" | "completed" | "failed"
    final_response: str
    error_message: str | None

    provider: str
    model: str
    metadata: dict[str, Any]
