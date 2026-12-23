from app.orchestration.schemas import ActionProposal
from app.orchestration.services.routing_service import (
    SENSITIVE_ACTION_KEYWORDS,
    map_intent_to_agent,
)
from app.orchestration.state import OrchestratorState


async def approval_checkpoint_node(state: OrchestratorState) -> dict:
    plan_steps = state.get("execution_plan") or []
    agent_results = state.get("agent_results") or []
    intent = state.get("intent", "unknown")
    user_message = state["user_message"]
    operation_scope = state.get("operation_scope", "response_only")

    proposals: list[dict] = []

    # Collect proposals emitted directly by specialized agents
    for res in agent_results:
        for prop in res.get("proposed_actions") or []:
            proposals.append(
                ActionProposal(
                    action_type=prop.get("action_type", "external_action"),
                    title=prop.get("title", "Proposed executive action"),
                    description=prop.get("description", ""),
                    assigned_agent=res.get("agent_id", map_intent_to_agent(intent)),
                    operation_scope=prop.get("operation_scope", "external_action"),
                    risk_level=prop.get("risk_level", "sensitive"),
                    requires_approval=bool(prop.get("requires_approval", True)),
                    status="awaiting_approval",
                ).model_dump()
            )

    # Also check plan steps that flagged requires_approval
    if not proposals:
        for step in plan_steps:
            step_requires = bool(step.get("requires_approval")) or step.get("operation_scope") == "external_action"
            if step_requires:
                proposals.append(
                    ActionProposal(
                        action_type=step.get("operation_scope", "external_action"),
                        title=step.get("title", "Proposed executive action"),
                        description=step.get("description", ""),
                        assigned_agent=step.get("assigned_agent", map_intent_to_agent(intent)),
                        operation_scope=step.get("operation_scope", "external_action"),
                        risk_level="sensitive",
                        requires_approval=True,
                        status="awaiting_approval",
                    ).model_dump()
                )

    if not proposals and (
        operation_scope == "external_action"
        or any(kw in user_message.lower() for kw in SENSITIVE_ACTION_KEYWORDS)
    ):
        proposals.append(
            ActionProposal(
                action_type="external_action",
                title="Approval-gated external action",
                description=f"Proposed action based on request: {user_message[:160]}",
                assigned_agent=map_intent_to_agent(intent),
                operation_scope="external_action",
                risk_level="sensitive",
                requires_approval=True,
                status="awaiting_approval",
            ).model_dump()
        )

    approval_required = len(proposals) > 0
    current_status = state.get("execution_status", "completed")
    if approval_required:
        next_status = "awaiting_approval"
    elif current_status in ("partially_completed", "failed"):
        next_status = current_status
    else:
        next_status = "completed"

    return {
        "action_proposals": proposals,
        "approval_required": approval_required,
        "approval_status": "awaiting_approval" if approval_required else "not_required",
        "execution_status": next_status,
    }
