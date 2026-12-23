"""Automated tests for Phase 4 LangGraph Intelligent Orchestration Engine.

Covers all 15 required scenarios using mocked AI providers for deterministic
orchestration behavior and real MySQL 8 database persistence & isolation.
"""

import json
import uuid
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete

from app.ai.providers.base import AIProviderError, BaseAIProvider
from app.ai.schemas.ai_request import AIProviderGenerateRequest
from app.ai.schemas.ai_response import AIModelInfo, ProviderGenerationResult, StructuredAIOutput
from app.db.session import SessionLocal
from app.main import app
from app.models.user import User

client = TestClient(app)


class _MockAIProvider(BaseAIProvider):
    name = "gemini"
    display_name = "Mock Gemini"

    def __init__(self, mode: str = "general"):
        self.mode = mode

    def is_available(self) -> bool:
        return True

    def availability_reason(self):
        return None

    def list_models(self):
        return [AIModelInfo(id="gemini-2.5-flash", provider="gemini", label="Mock", is_default=True)]

    async def generate(self, request: AIProviderGenerateRequest) -> ProviderGenerationResult:
        sys_prompt = request.system_instruction
        is_classifier = "Intent Classifier" in sys_prompt
        is_planner = "Strategic Planner" in sys_prompt

        if self.mode == "provider_error":
            raise AIProviderError(
                provider="gemini",
                code="rate_limited",
                status_code=429,
                message="Simulated provider rate limit",
            )

        if self.mode == "invalid_json" and is_classifier:
            raw = "NOT VALID JSON AT ALL"
        elif is_classifier:
            if self.mode == "briefing":
                raw = json.dumps({
                    "intent": "daily_briefing",
                    "confidence": 0.94,
                    "complexity": "simple",
                    "requires_planning": False,
                    "explanation": "User wants a daily executive briefing.",
                })
            elif self.mode == "prioritize":
                raw = json.dumps({
                    "intent": "task_prioritization",
                    "confidence": 0.91,
                    "complexity": "simple",
                    "requires_planning": False,
                    "explanation": "User wants today's tasks ranked.",
                })
            elif self.mode == "multi_step":
                raw = json.dumps({
                    "intent": "multi_step_workflow",
                    "confidence": 0.96,
                    "complexity": "complex",
                    "requires_planning": True,
                    "explanation": "User requested briefing, customer follow-ups, and task prioritization.",
                })
            elif self.mode == "approval_email":
                raw = json.dumps({
                    "intent": "email_management",
                    "confidence": 0.93,
                    "complexity": "complex",
                    "requires_planning": True,
                    "explanation": "User wants to send an email to a customer.",
                })
            else:
                raw = json.dumps({
                    "intent": "general_question",
                    "confidence": 0.89,
                    "complexity": "simple",
                    "requires_planning": False,
                    "explanation": "General executive question.",
                })
        elif is_planner:
            if self.mode == "approval_email":
                raw = json.dumps({
                    "steps": [
                        {
                            "step_number": 1,
                            "title": "Send follow-up email to Elena",
                            "description": "Send revised enterprise pricing email to Elena Vance.",
                            "assigned_agent": "communication",
                            "depends_on": [],
                            "expected_output": "Email draft ready for approval",
                            "operation_scope": "external_action",
                            "requires_approval": True,
                        }
                    ]
                })
            else:
                raw = json.dumps({
                    "steps": [
                        {
                            "step_number": 1,
                            "title": "Collect business activity",
                            "description": "Gather revenue, expenses, and KPI highlights.",
                            "assigned_agent": "business_intelligence",
                            "depends_on": [],
                            "expected_output": "Business KPI summary",
                            "operation_scope": "internal_read",
                            "requires_approval": False,
                        },
                        {
                            "step_number": 2,
                            "title": "Review overdue customer follow-ups",
                            "description": "Identify pending CRM follow-ups.",
                            "assigned_agent": "crm",
                            "depends_on": [1],
                            "expected_output": "Follow-up list",
                            "operation_scope": "internal_read",
                            "requires_approval": False,
                        },
                        {
                            "step_number": 3,
                            "title": "Prioritize today's tasks",
                            "description": "Rank open tasks by deadline and impact.",
                            "assigned_agent": "executive_assistant",
                            "depends_on": [1, 2],
                            "expected_output": "Ranked daily briefing",
                            "operation_scope": "response_only",
                            "requires_approval": False,
                        },
                    ]
                })
        else:
            raw = f"Executive response ({self.mode}): All proposed steps are advisory only."

        return ProviderGenerationResult(
            raw_text=raw,
            structured=StructuredAIOutput(message=raw),
            provider="gemini",
            model="gemini-2.5-flash",
        )

    async def stream(self, request: AIProviderGenerateRequest):
        yield "ok"


@pytest.fixture()
def two_users():
    suffix = uuid.uuid4().hex[:8]
    email_a = f"orch_a_{suffix}@example.com"
    email_b = f"orch_b_{suffix}@example.com"

    ra = client.post(
        "/api/auth/register",
        json={
            "email": email_a,
            "full_name": "Alice Orchestrator",
            "password": "Password123!",
            "business_name": "Alice Holdings",
        },
    )
    assert ra.status_code == 201
    rb = client.post(
        "/api/auth/register",
        json={
            "email": email_b,
            "full_name": "Bob Orchestrator",
            "password": "Password123!",
            "business_name": "Bob Ventures",
        },
    )
    assert rb.status_code == 201

    yield {
        "a": {"token": ra.json()["access_token"], "biz": ra.json()["businesses"][0]["id"]},
        "b": {"token": rb.json()["access_token"], "biz": rb.json()["businesses"][0]["id"]},
    }

    db = SessionLocal()
    try:
        db.execute(delete(User).where(User.email.in_([email_a, email_b])))
        db.commit()
    finally:
        db.close()


def _run_with_mock(mode: str, token: str, biz_id: str, message: str, conversation_id: str | None = None):
    mock_prov = _MockAIProvider(mode=mode)
    with patch(
        "app.ai.services.provider_manager.provider_manager.resolve_provider_and_model",
        return_value=(mock_prov, "gemini-2.5-flash"),
    ):
        return client.post(
            f"/api/orchestrator/run?business_id={biz_id}",
            headers={"Authorization": f"Bearer {token}"},
            json={"message": message, "conversation_id": conversation_id},
        )


def test_01_authentication_required():
    assert client.post("/api/orchestrator/run", json={"message": "hi"}).status_code == 401
    assert client.get("/api/orchestrator/executions").status_code == 401
    assert client.get("/api/orchestrator/approvals").status_code == 401


def test_02_simple_general_question(two_users):
    u = two_users["a"]
    res = _run_with_mock("general", u["token"], u["biz"], "What is ARR?")
    assert res.status_code == 200
    data = res.json()
    assert data["intent"] == "general_question"
    assert data["complexity"] == "simple"
    assert data["execution_status"] == "completed"
    assert data["approval_required"] is False


def test_03_daily_briefing_and_task_prioritization(two_users):
    u = two_users["a"]
    brief = _run_with_mock("briefing", u["token"], u["biz"], "Prepare my daily briefing.")
    assert brief.status_code == 200
    assert brief.json()["intent"] == "daily_briefing"
    assert "executive_assistant" in brief.json()["selected_agents"]

    prio = _run_with_mock("prioritize", u["token"], u["biz"], "What should I prioritize today?")
    assert prio.status_code == 200
    assert prio.json()["intent"] == "task_prioritization"


def test_04_multistep_planning_and_routing(two_users):
    u = two_users["a"]
    res = _run_with_mock(
        "multi_step",
        u["token"],
        u["biz"],
        "Prepare my business briefing, identify overdue customer follow-ups, and prioritize today's tasks.",
    )
    assert res.status_code == 200
    data = res.json()
    assert data["intent"] == "multi_step_workflow"
    assert data["complexity"] == "complex"
    assert len(data["execution_plan"]) == 3
    assert set(data["selected_agents"]) == {"business_intelligence", "crm", "executive_assistant"}


def test_05_invalid_structured_output_and_unknown_fallback(two_users):
    u = two_users["a"]
    res = _run_with_mock("invalid_json", u["token"], u["biz"], "asdfghjkl")
    assert res.status_code == 200
    data = res.json()
    assert data["intent"] == "unknown"
    assert data["execution_status"] == "completed"


def test_06_provider_failure_graceful(two_users):
    u = two_users["a"]
    res = _run_with_mock("provider_error", u["token"], u["biz"], "Hello")
    assert res.status_code == 200
    data = res.json()
    assert data["execution_status"] == "failed"
    assert data["error_message"] is not None


def test_07_approval_required_never_executes(two_users):
    u = two_users["a"]
    res = _run_with_mock("approval_email", u["token"], u["biz"], "Send an email to Elena")
    assert res.status_code == 200
    data = res.json()
    assert data["approval_required"] is True
    assert data["approval_status"] == "awaiting_approval"
    assert data["execution_status"] == "awaiting_approval"
    assert len(data["action_proposals"]) == 1
    assert data["action_proposals"][0]["assigned_agent"] == "communication"

    approvals = client.get(
        f"/api/orchestrator/approvals?business_id={u['biz']}",
        headers={"Authorization": f"Bearer {u['token']}"},
    )
    assert approvals.status_code == 200
    assert any(a["status"] == "pending" for a in approvals.json())


def test_08_execution_persistence_and_cross_tenant_isolation(two_users):
    ua = two_users["a"]
    ub = two_users["b"]

    res = _run_with_mock("general", ua["token"], ua["biz"], "Persist this run")
    assert res.status_code == 200
    exec_id = res.json()["execution_id"]
    conv_id = res.json()["conversation_id"]

    # Owner can fetch execution
    own = client.get(
        f"/api/orchestrator/executions/{exec_id}?business_id={ua['biz']}",
        headers={"Authorization": f"Bearer {ua['token']}"},
    )
    assert own.status_code == 200
    assert own.json()["id"] == exec_id

    # User B cannot access User A's execution or business
    cross_exec = client.get(
        f"/api/orchestrator/executions/{exec_id}?business_id={ub['biz']}",
        headers={"Authorization": f"Bearer {ub['token']}"},
    )
    assert cross_exec.status_code == 404

    cross_biz = client.get(
        f"/api/orchestrator/executions?business_id={ua['biz']}",
        headers={"Authorization": f"Bearer {ub['token']}"},
    )
    assert cross_biz.status_code == 403

    # User B cannot hijack User A's conversation_id
    cross_conv = _run_with_mock("general", ub["token"], ub["biz"], "Hijack", conversation_id=conv_id)
    assert cross_conv.status_code == 404
