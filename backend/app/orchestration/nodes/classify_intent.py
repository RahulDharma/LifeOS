import json
import re

from pydantic import ValidationError

from app.ai.providers.base import AIProviderError
from app.ai.schemas.ai_request import AIMessageItem, AIProviderGenerateRequest
from app.ai.services.provider_manager import provider_manager
from app.orchestration.schemas import IntentClassificationOutput
from app.orchestration.state import OrchestratorState

_CLASSIFIER_SYSTEM_PROMPT = (
    "You are the Intent Classifier for LifeOS, an AI executive assistant.\n"
    "Classify the user's request into one of these exact intent values:\n"
    "general_question, daily_briefing, email_management, calendar_management, "
    "task_management, task_prioritization, customer_management, business_analysis, "
    "research, marketing, reminder_management, multi_step_workflow, unknown.\n\n"
    "Rules:\n"
    "- Set complexity='complex' and requires_planning=true if the request involves multiple steps, "
    "multiple domains (e.g. briefing + follow-ups + tasks), or coordinating actions.\n"
    "- Set complexity='simple' and requires_planning=false for direct questions or single-step lookups.\n"
    "- Return ONLY valid JSON with keys: intent, confidence (0..1), complexity, requires_planning, explanation."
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


async def classify_intent_node(state: OrchestratorState) -> dict:
    user_message = state["user_message"]
    try:
        provider, model = provider_manager.resolve_provider_and_model(
            provider_name=state.get("provider"),
            model_name=state.get("model"),
        )
        req = AIProviderGenerateRequest(
            messages=[AIMessageItem(role="user", content=user_message)],
            system_instruction=_CLASSIFIER_SYSTEM_PROMPT,
            model=model,
            temperature=0.1,
            max_tokens=300,
            structured_output=False,
        )
        result = await provider.generate(req)
        parsed_dict = _extract_json_object(result.raw_text)
        if parsed_dict is not None:
            classified = IntentClassificationOutput.model_validate(parsed_dict)
        else:
            classified = IntentClassificationOutput(
                intent="unknown",
                confidence=0.4,
                complexity="simple",
                requires_planning=False,
                explanation="Could not parse structured intent; using safe fallback.",
            )
        return {
            "intent": classified.intent,
            "intent_confidence": classified.confidence,
            "complexity": classified.complexity,
            "requires_planning": classified.requires_planning,
            "intent_explanation": classified.explanation,
            "execution_status": "planning" if classified.requires_planning else "routing",
            "provider": provider.name,
            "model": model,
            "error_message": None,
        }
    except AIProviderError as exc:
        return {
            "intent": "unknown",
            "intent_confidence": 0.0,
            "complexity": "simple",
            "requires_planning": False,
            "intent_explanation": "AI provider error during intent classification.",
            "execution_status": "failed",
            "error_message": exc.message,
        }
    except (ValidationError, Exception):
        return {
            "intent": "unknown",
            "intent_confidence": 0.4,
            "complexity": "simple",
            "requires_planning": False,
            "intent_explanation": "Fallback classification applied.",
            "execution_status": "routing",
            "error_message": None,
        }
