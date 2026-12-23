from langchain_core.runnables import RunnableConfig

from app.agents import agent_registry
from app.agents.base.agent_context import AgentContext
from app.agents.base.agent_result import AgentResult
from app.agents.base.agent_schemas import AgentInput
from app.orchestration.services.routing_service import map_intent_to_agent
from app.orchestration.state import OrchestratorState

MAX_ORCHESTRATED_STEPS = 10


def _order_steps_by_dependency(steps: list[dict]) -> list[dict]:
    """Topological ordering of plan steps with cycle/infinite-loop guard."""
    if not steps:
        return []
    remaining = list(steps[:MAX_ORCHESTRATED_STEPS])
    ordered: list[dict] = []
    completed_nums: set[int] = set()

    while remaining and len(ordered) < MAX_ORCHESTRATED_STEPS:
        progressed = False
        next_remaining: list[dict] = []
        for step in remaining:
            deps = set(step.get("depends_on") or [])
            if deps.issubset(completed_nums):
                ordered.append(step)
                completed_nums.add(int(step.get("step_number", len(ordered))))
                progressed = True
            else:
                next_remaining.append(step)
        if not progressed:
            ordered.extend(next_remaining)
            break
        remaining = next_remaining
    return ordered


async def execute_agents_node(state: OrchestratorState, config: RunnableConfig) -> dict:
    context: AgentContext | None = (config.get("configurable") or {}).get("agent_context")
    if context is None:
        return {
            "agent_results": [],
            "execution_status": "failed",
            "error_message": "Missing authenticated AgentContext.",
        }

    plan_steps = state.get("execution_plan") or []
    intent = state.get("intent", "unknown")
    user_message = state["user_message"]

    if not plan_steps:
        fallback_agent = map_intent_to_agent(intent)
        plan_steps = [
            {
                "step_number": 1,
                "title": "Execute executive request",
                "description": user_message,
                "assigned_agent": fallback_agent,
                "depends_on": [],
                "operation_scope": state.get("operation_scope", "internal_read"),
                "requires_approval": False,
            }
        ]

    ordered_steps = _order_steps_by_dependency(plan_steps)
    results: list[dict] = []
    outputs_by_step: dict[int, dict] = {}
    executed_step_nums: set[int] = set()

    for idx, step in enumerate(ordered_steps, start=1):
        step_num = int(step.get("step_number", idx))
        if step_num in executed_step_nums:
            continue
        executed_step_nums.add(step_num)

        agent_id = str(step.get("assigned_agent") or map_intent_to_agent(intent))
        agent = agent_registry.get(agent_id)
        if agent is None:
            unavailable_res = AgentResult(
                agent_id=agent_id,
                agent_name=agent_id,
                step_number=step_num,
                status="unavailable",
                operation_scope=step.get("operation_scope", "internal_read"),
                summary=f"Agent '{agent_id}' is not registered or unavailable.",
                error_message="Agent unavailable",
            )
            results.append(unavailable_res.model_dump())
            continue

        dep_outputs = {
            dep: outputs_by_step[dep]
            for dep in (step.get("depends_on") or [])
            if dep in outputs_by_step
        }
        agent_input = AgentInput(
            step_number=step_num,
            instruction=f"{step.get('title', '')}: {step.get('description', user_message)}".strip(": "),
            intent=intent,
            operation_scope=step.get("operation_scope", "internal_read"),
            requires_approval=bool(step.get("requires_approval", False)),
            dependency_outputs=dep_outputs,
        )
        res = await agent.run(context, agent_input)
        results.append(res.model_dump())
        if res.status in ("completed", "awaiting_approval"):
            outputs_by_step[step_num] = {
                "agent_id": res.agent_id,
                "summary": res.summary,
                "data": res.data,
            }

    statuses = {r["status"] for r in results}
    if statuses == {"failed"} or statuses == {"unavailable"}:
        overall_status = "failed"
    elif "failed" in statuses or "unavailable" in statuses:
        overall_status = "partially_completed"
    elif "awaiting_approval" in statuses:
        overall_status = "awaiting_approval"
    else:
        overall_status = "completed"

    return {
        "agent_results": results,
        "execution_status": overall_status,
    }
