from app.orchestration.services.routing_service import (
    collect_selected_agents,
    determine_operation_scope,
)
from app.orchestration.state import OrchestratorState


async def route_task_node(state: OrchestratorState) -> dict:
    intent = state.get("intent", "unknown")
    plan_steps = state.get("execution_plan") or []
    user_message = state["user_message"]

    selected_agents = collect_selected_agents(intent, plan_steps)
    operation_scope = determine_operation_scope(intent, user_message, plan_steps)

    return {
        "selected_agents": selected_agents,
        "operation_scope": operation_scope,
        "execution_status": "routing",
    }
