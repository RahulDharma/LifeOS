from app.agents import agent_registry
from app.orchestration.schemas import AgentName, OperationScope

INTENT_TO_AGENT: dict[str, AgentName] = {
    "general_question": "executive_assistant",
    "daily_briefing": "executive_assistant",
    "task_management": "executive_assistant",
    "task_prioritization": "executive_assistant",
    "reminder_management": "executive_assistant",
    "email_management": "communication",
    "calendar_management": "calendar_scheduler",
    "customer_management": "crm",
    "business_analysis": "business_intelligence",
    "research": "research",
    "marketing": "marketing",
    "multi_step_workflow": "executive_assistant",
    "unknown": "executive_assistant",
}

SENSITIVE_ACTION_KEYWORDS = (
    "send email",
    "send an email",
    "reply to",
    "email ",
    "book ",
    "schedule a meeting",
    "schedule meeting",
    "cancel meeting",
    "reschedule",
    "make payment",
    "pay ",
    "transfer ",
    "delete ",
    "publish ",
    "post to ",
)


def map_intent_to_agent(intent: str) -> AgentName:
    matched = agent_registry.find_by_intent(intent)
    if matched:
        return matched[0].agent_id  # type: ignore[return-value]
    return INTENT_TO_AGENT.get(intent, "executive_assistant")


def determine_operation_scope(intent: str, user_message: str, plan_steps: list[dict]) -> OperationScope:
    if plan_steps:
        scopes = {step.get("operation_scope", "internal_read") for step in plan_steps}
        if "external_action" in scopes:
            return "external_action"
        if "internal_write" in scopes:
            return "internal_write"
        if "internal_read" in scopes:
            return "internal_read"
        return "response_only"

    lowered = user_message.lower()
    if any(kw in lowered for kw in SENSITIVE_ACTION_KEYWORDS):
        return "external_action"
    if intent in ("general_question", "unknown"):
        return "response_only"
    return "internal_read"


def collect_selected_agents(intent: str, plan_steps: list[dict]) -> list[AgentName]:
    agents: list[AgentName] = []
    for step in plan_steps:
        agent_id = step.get("assigned_agent")
        if agent_id and agent_id not in agents:
            agents.append(agent_id)
    if not agents:
        agents.append(map_intent_to_agent(intent))
    return agents
