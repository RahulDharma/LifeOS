import json
import re

from pydantic import ValidationError

from app.ai.providers.base import AIProviderError
from app.ai.schemas.ai_request import AIMessageItem, AIProviderGenerateRequest
from app.ai.services.provider_manager import provider_manager
from app.orchestration.schemas import ExecutionPlanStep, PlanningOutput
from app.orchestration.services.routing_service import (
    SENSITIVE_ACTION_KEYWORDS,
    map_intent_to_agent,
)
from app.orchestration.state import OrchestratorState

_PLANNER_SYSTEM_PROMPT = (
    "You are the Strategic Planner for LifeOS.\n"
    "Break the user's complex request into ordered actionable steps.\n"
    "Allowed assigned_agent values: executive_assistant, communication, calendar_scheduler, "
    "crm, business_intelligence, research, marketing.\n"
    "Allowed operation_scope values: response_only, internal_read, internal_write, external_action.\n"
    "Set requires_approval=true for any external_action (sending email, booking/cancelling meetings, "
    "payments, publishing marketing, deleting records, modifying sensitive business data).\n"
    "Return ONLY valid JSON: {\"steps\": [{\"step_number\": 1, \"title\": \"...\", "
    "\"description\": \"...\", \"assigned_agent\": \"...\", \"depends_on\": [], "
    "\"expected_output\": \"...\", \"operation_scope\": \"internal_read\", \"requires_approval\": false}]}"
)


def _extract_json_object(raw: str) -> dict | None:
    cleaned = raw.strip()
    fence = re.match(r"^```(?:json)?\s*([\s\S]*?)\s*```$", cleaned, flags=re.IGNORECASE)
    if fence:
        cleaned = fence.group(1).strip()
    try:
        obj = json.loads(cleaned)
        return obj if isinstance(obj, dict) else None
    except json.JSONDecodeError:
        return None


def _fallback_plan(intent: str, user_message: str) -> list[dict]:
    agent = map_intent_to_agent(intent)
    is_sensitive = any(kw in user_message.lower() for kw in SENSITIVE_ACTION_KEYWORDS)
    step = ExecutionPlanStep(
        step_number=1,
        title=f"Handle {intent.replace('_', ' ')}",
        description=f"Prepare structured proposal for: {user_message[:140]}",
        assigned_agent=agent,
        depends_on=[],
        expected_output="Structured executive recommendation",
        operation_scope="external_action" if is_sensitive else "internal_read",
        requires_approval=is_sensitive,
    )
    return [step.model_dump()]


async def create_plan_node(state: OrchestratorState) -> dict:
    intent = state.get("intent", "unknown")
    user_message = state["user_message"]
    requires_planning = bool(state.get("requires_planning", False))

    if not requires_planning:
        if intent in ("general_question", "unknown"):
            return {
                "execution_plan": [],
                "current_step": 0,
                "execution_status": "routing",
            }
        return {
            "execution_plan": _fallback_plan(intent, user_message),
            "current_step": 1,
            "execution_status": "routing",
        }

    try:
        provider, model = provider_manager.resolve_provider_and_model(
            provider_name=state.get("provider"),
            model_name=state.get("model"),
        )
        req = AIProviderGenerateRequest(
            messages=[
                AIMessageItem(
                    role="user",
                    content=f"Intent: {intent}\nUser Request: {user_message}",
                )
            ],
            system_instruction=_PLANNER_SYSTEM_PROMPT,
            model=model,
            temperature=0.2,
            max_tokens=900,
            structured_output=False,
        )
        result = await provider.generate(req)
        parsed = _extract_json_object(result.raw_text)
        if parsed is not None:
            plan = PlanningOutput.model_validate(parsed)
            if plan.steps:
                return {
                    "execution_plan": [s.model_dump() for s in plan.steps],
                    "current_step": 1,
                    "execution_status": "routing",
                }
    except (AIProviderError, ValidationError, Exception):
        pass

    return {
        "execution_plan": _fallback_plan(intent, user_message),
        "current_step": 1,
        "execution_status": "routing",
    }
