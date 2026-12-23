from langgraph.graph import END, START, StateGraph

from app.orchestration.nodes.approval_checkpoint import approval_checkpoint_node
from app.orchestration.nodes.classify_intent import classify_intent_node
from app.orchestration.nodes.create_plan import create_plan_node
from app.orchestration.nodes.error_handler import error_handler_node
from app.orchestration.nodes.execute_agents import execute_agents_node
from app.orchestration.nodes.generate_response import generate_response_node
from app.orchestration.nodes.route_task import route_task_node
from app.orchestration.state import OrchestratorState


def _route_after_classification(state: OrchestratorState) -> str:
    if state.get("execution_status") == "failed" or state.get("error_message"):
        return "error_handler"
    return "create_plan"


def build_orchestrator_graph():
    builder = StateGraph(OrchestratorState)

    builder.add_node("classify_intent", classify_intent_node)
    builder.add_node("create_plan", create_plan_node)
    builder.add_node("route_task", route_task_node)
    builder.add_node("execute_agents", execute_agents_node)
    builder.add_node("approval_checkpoint", approval_checkpoint_node)
    builder.add_node("generate_response", generate_response_node)
    builder.add_node("error_handler", error_handler_node)

    builder.add_edge(START, "classify_intent")
    builder.add_conditional_edges(
        "classify_intent",
        _route_after_classification,
        {
            "error_handler": "error_handler",
            "create_plan": "create_plan",
        },
    )
    builder.add_edge("create_plan", "route_task")
    builder.add_edge("route_task", "execute_agents")
    builder.add_edge("execute_agents", "approval_checkpoint")
    builder.add_edge("approval_checkpoint", "generate_response")
    builder.add_edge("generate_response", END)
    builder.add_edge("error_handler", END)

    return builder.compile()


orchestrator_graph = build_orchestrator_graph()
