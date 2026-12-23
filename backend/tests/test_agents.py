"""Comprehensive tests for Phase 5 Specialized AI Agents and Multi-Agent Orchestration."""

import json
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete

from app.agents import agent_registry
from app.agents.base.agent_registry import AgentRegistry, DuplicateAgentError
from app.agents.executive_assistant.agent import ExecutiveAssistantAgent
from app.ai.providers.base import AIProviderError, BaseAIProvider
from app.ai.schemas.ai_request import AIProviderGenerateRequest
from app.ai.schemas.ai_response import AIModelInfo, ProviderGenerationResult, StructuredAIOutput
from app.db.session import SessionLocal
from app.main import app
from app.models.crm_bi import BusinessActivity, Customer, CustomerInteraction
from app.models.user import User
from app.models.workspace import CalendarEvent, Task

client = TestClient(app)


class _AgentTestMockProvider(BaseAIProvider):
    name = "gemini"
    display_name = "Mock Gemini"

    def __init__(self, scenario: str = "default"):
        self.scenario = scenario

    def is_available(self) -> bool:
        return True

    def availability_reason(self):
        return None

    def list_models(self):
        return [AIModelInfo(id="gemini-2.5-flash", provider="gemini", label="Mock", is_default=True)]

    async def generate(self, request: AIProviderGenerateRequest) -> ProviderGenerationResult:
        sys_prompt = request.system_instruction
        if self.scenario == "provider_error":
            raise AIProviderError(
                provider="gemini",
                code="rate_limited",
                status_code=429,
                message="Mock rate limit",
            )

        if "Intent Classifier" in sys_prompt:
            mapping = {
                "tasks": ("task_prioritization", "simple", False),
                "email": ("email_management", "simple", False),
                "calendar": ("calendar_management", "simple", False),
                "crm": ("customer_management", "simple", False),
                "bi": ("business_analysis", "simple", False),
                "research": ("research", "simple", False),
                "marketing": ("marketing", "simple", False),
                "multi": ("multi_step_workflow", "complex", True),
                "partial": ("multi_step_workflow", "complex", True),
            }
            intent, comp, plan = mapping.get(self.scenario, ("daily_briefing", "simple", False))
            raw = json.dumps({
                "intent": intent,
                "confidence": 0.95,
                "complexity": comp,
                "requires_planning": plan,
                "explanation": f"Classified as {intent}.",
            })
        elif "Strategic Planner" in sys_prompt:
            if self.scenario == "partial":
                steps = [
                    {
                        "step_number": 1,
                        "title": "Analyze CRM follow-ups",
                        "description": "Retrieve customers needing follow-up",
                        "assigned_agent": "crm",
                        "depends_on": [],
                        "expected_output": "CRM report",
                        "operation_scope": "internal_read",
                        "requires_approval": False,
                    },
                    {
                        "step_number": 2,
                        "title": "Invoke non-existent agent",
                        "description": "Test unavailable agent handling",
                        "assigned_agent": "executive_assistant",
                        "depends_on": [1],
                        "expected_output": "Briefing",
                        "operation_scope": "internal_read",
                        "requires_approval": False,
                    },
                ]
            else:
                steps = [
                    {
                        "step_number": 1,
                        "title": "Retrieve customers needing follow-up",
                        "description": "Check CRM records",
                        "assigned_agent": "crm",
                        "depends_on": [],
                        "expected_output": "Follow-up list",
                        "operation_scope": "internal_read",
                        "requires_approval": False,
                    },
                    {
                        "step_number": 2,
                        "title": "Analyze business metrics",
                        "description": "Summarize BusinessActivity",
                        "assigned_agent": "business_intelligence",
                        "depends_on": [],
                        "expected_output": "BI summary",
                        "operation_scope": "internal_read",
                        "requires_approval": False,
                    },
                    {
                        "step_number": 3,
                        "title": "Prepare combined briefing",
                        "description": "Synthesize CRM and BI outputs",
                        "assigned_agent": "executive_assistant",
                        "depends_on": [1, 2],
                        "expected_output": "Combined briefing",
                        "operation_scope": "internal_read",
                        "requires_approval": False,
                    },
                ]
            raw = json.dumps({"steps": steps})
        else:
            raw = f"Synthesized response for scenario '{self.scenario}'."

        return ProviderGenerationResult(
            raw_text=raw,
            structured=StructuredAIOutput(message=raw),
            provider="gemini",
            model="gemini-2.5-flash",
        )

    async def stream(self, request: AIProviderGenerateRequest):
        yield "ok"


@pytest.fixture()
def seeded_users():
    suffix = uuid.uuid4().hex[:8]
    email_a = f"agent_a_{suffix}@example.com"
    email_b = f"agent_b_{suffix}@example.com"

    ra = client.post(
        "/api/auth/register",
        json={
            "email": email_a,
            "full_name": "Alice AgentTest",
            "password": "Password123!",
            "business_name": "Alice Co",
        },
    )
    assert ra.status_code == 201
    rb = client.post(
        "/api/auth/register",
        json={
            "email": email_b,
            "full_name": "Bob AgentTest",
            "password": "Password123!",
            "business_name": "Bob Co",
        },
    )
    assert rb.status_code == 201

    user_a_id = uuid.UUID(ra.json()["user"]["id"])
    biz_a_id = uuid.UUID(ra.json()["businesses"][0]["id"])

    # Seed tasks, calendar conflict, customers, and business activity for User A
    db = SessionLocal()
    try:
        now = datetime.now(timezone.utc)
        db.add(
            Task(
                user_id=user_a_id,
                business_id=biz_a_id,
                title="Overdue Board Deck",
                due_at=now - timedelta(days=1),
                due_label="Yesterday",
                priority="high",
                category="Executive",
                completed=False,
            )
        )
        db.add_all([
            CalendarEvent(
                user_id=user_a_id,
                business_id=biz_a_id,
                title="Leadership Sync",
                start_at=now + timedelta(hours=2),
                end_at=now + timedelta(hours=3),
                participants=["Team"],
            ),
            CalendarEvent(
                user_id=user_a_id,
                business_id=biz_a_id,
                title="Overlapping Vendor Call",
                start_at=now + timedelta(hours=2, minutes=30),
                end_at=now + timedelta(hours=3, minutes=30),
                participants=["Vendor"],
            ),
        ])
        cust = Customer(
            user_id=user_a_id,
            business_id=biz_a_id,
            name="Elena Vance",
            email=f"elena_{suffix}@example.com",
            company="Northstar",
            stage="Proposal",
            status="active",
        )
        db.add(cust)
        db.flush()
        db.add(
            CustomerInteraction(
                customer_id=cust.id,
                user_id=user_a_id,
                business_id=biz_a_id,
                channel="email",
                summary="Discussed 35-seat expansion",
                occurred_at=now - timedelta(days=12),
            )
        )
        db.add_all([
            BusinessActivity(
                user_id=user_a_id,
                business_id=biz_a_id,
                activity_type="revenue",
                title="Enterprise Contract",
                amount=Decimal("25000.00"),
                currency="USD",
            ),
            BusinessActivity(
                user_id=user_a_id,
                business_id=biz_a_id,
                activity_type="expense",
                title="Cloud Hosting",
                amount=Decimal("3200.00"),
                currency="USD",
            ),
        ])
        db.commit()
    finally:
        db.close()

    yield {
        "a": {"token": ra.json()["access_token"], "biz": str(biz_a_id)},
        "b": {"token": rb.json()["access_token"], "biz": rb.json()["businesses"][0]["id"]},
    }

    db = SessionLocal()
    try:
        db.execute(delete(User).where(User.email.in_([email_a, email_b])))
        db.commit()
    finally:
        db.close()


def _run_scenario(scenario: str, token: str, biz_id: str, message: str):
    mock_prov = _AgentTestMockProvider(scenario=scenario)
    with patch(
        "app.ai.services.provider_manager.provider_manager.resolve_provider_and_model",
        return_value=(mock_prov, "gemini-2.5-flash"),
    ):
        return client.post(
            f"/api/orchestrator/run?business_id={biz_id}",
            headers={"Authorization": f"Bearer {token}"},
            json={"message": message},
        )


def test_registry_and_agent_endpoints(seeded_users):
    # 1. Registry has all 7 agents
    assert len(agent_registry.list_agents()) == 7
    assert agent_registry.get("crm") is not None

    # 2. Duplicate registration rejected
    temp_reg = AgentRegistry()
    temp_reg.register(ExecutiveAssistantAgent())
    with pytest.raises(DuplicateAgentError):
        temp_reg.register(ExecutiveAssistantAgent())

    # 3. /api/agents endpoints
    u = seeded_users["a"]
    assert client.get("/api/agents").status_code == 401
    r_list = client.get("/api/agents", headers={"Authorization": f"Bearer {u['token']}"})
    assert r_list.status_code == 200 and len(r_list.json()) == 7
    r_cap = client.get("/api/agents/crm/capabilities", headers={"Authorization": f"Bearer {u['token']}"})
    assert r_cap.status_code == 200 and "customer_management" in r_cap.json()["supported_intents"]


def test_executive_assistant_tasks_and_prioritization(seeded_users):
    u = seeded_users["a"]
    res = _run_scenario("tasks", u["token"], u["biz"], "What should I prioritize today?")
    assert res.status_code == 200
    data = res.json()
    assert data["agent_results"][0]["agent_id"] == "executive_assistant"
    ea_data = data["agent_results"][0]["data"]
    assert ea_data["overdue_task_count"] >= 1
    assert ea_data["prioritized_tasks"][0]["overdue"] is True


def test_communication_email_draft_requires_approval(seeded_users):
    u = seeded_users["a"]
    res = _run_scenario("email", u["token"], u["biz"], "Draft and send an email about delayed delivery.")
    assert res.status_code == 200
    data = res.json()
    assert data["approval_required"] is True
    assert data["execution_status"] == "awaiting_approval"
    assert data["agent_results"][0]["agent_id"] == "communication"


def test_calendar_conflict_detection(seeded_users):
    u = seeded_users["a"]
    res = _run_scenario("calendar", u["token"], u["biz"], "Find scheduling conflicts this week.")
    assert res.status_code == 200
    cal_data = res.json()["agent_results"][0]["data"]
    assert cal_data["event_count"] == 2
    assert cal_data["conflict_count"] == 1


def test_crm_customer_and_followup_identification(seeded_users):
    u = seeded_users["a"]
    res = _run_scenario("crm", u["token"], u["biz"], "Show customers who need follow-up.")
    assert res.status_code == 200
    crm_data = res.json()["agent_results"][0]["data"]
    assert crm_data["total_active_customers"] == 1
    assert crm_data["followup_needed_count"] == 1
    assert crm_data["followup_candidates"][0]["name"] == "Elena Vance"


def test_bi_metrics_and_missing_data_handling(seeded_users):
    ua = seeded_users["a"]
    ub = seeded_users["b"]

    res_a = _run_scenario("bi", ua["token"], ua["biz"], "Give me a business performance summary.")
    assert res_a.status_code == 200
    bi_a = res_a.json()["agent_results"][0]["data"]
    assert bi_a["has_financial_data"] is True
    assert bi_a["revenue_total"] == "25000.00"
    assert bi_a["expense_total"] == "3200.00"
    assert bi_a["net_total"] == "21800.00"

    # User B has no BusinessActivity rows: must report missing data, never fabricate
    res_b = _run_scenario("bi", ub["token"], ub["biz"], "Give me a business performance summary.")
    assert res_b.status_code == 200
    bi_b = res_b.json()["agent_results"][0]["data"]
    assert bi_b["has_financial_data"] is False
    assert bi_b["revenue_total"] is None
    assert len(bi_b["missing_data"]) >= 1


def test_research_and_marketing_agents(seeded_users):
    u = seeded_users["a"]
    with patch("app.core.config.settings.tavily_api_key", ""):
        res_r = _run_scenario("research", u["token"], u["biz"], "Prepare a competitor analysis.")
    assert res_r.status_code == 200
    assert res_r.json()["agent_results"][0]["agent_id"] == "research"
    assert res_r.json()["agent_results"][0]["data"]["live_web_access"] is False

    res_m = _run_scenario("marketing", u["token"], u["biz"], "Create a 7-day Instagram content plan.")
    assert res_m.status_code == 200
    assert res_m.json()["agent_results"][0]["agent_id"] == "marketing"


def test_multi_agent_orchestration_and_execution_logging(seeded_users):
    u = seeded_users["a"]
    res = _run_scenario(
        "multi",
        u["token"],
        u["biz"],
        "Prepare my daily business briefing and identify customers who need follow-up.",
    )
    assert res.status_code == 200
    data = res.json()
    assert len(data["agent_results"]) == 3
    assert [r["agent_id"] for r in data["agent_results"]] == [
        "crm",
        "business_intelligence",
        "executive_assistant",
    ]

    exec_detail = client.get(
        f"/api/orchestrator/executions/{data['execution_id']}?business_id={u['biz']}",
        headers={"Authorization": f"Bearer {u['token']}"},
    )
    assert exec_detail.status_code == 200
    assert len(exec_detail.json()["agent_results"]) == 3


def test_partial_agent_failure_and_provider_failure(seeded_users):
    u = seeded_users["a"]
    # Simulate an unavailable agent in registry during execution
    saved_agent = agent_registry._agents.pop("crm", None)
    try:
        res = _run_scenario("partial", u["token"], u["biz"], "Run partial workflow")
        assert res.status_code == 200
        data = res.json()
        assert data["execution_status"] == "partially_completed"
        assert data["agent_results"][0]["status"] == "unavailable"
        assert data["agent_results"][1]["status"] == "completed"
    finally:
        if saved_agent is not None:
            agent_registry._agents["crm"] = saved_agent

    # Provider failure during classification
    err_res = _run_scenario("provider_error", u["token"], u["biz"], "Hello")
    assert err_res.status_code == 200
    assert err_res.json()["execution_status"] == "failed"


def test_cross_business_and_cross_user_isolation(seeded_users):
    ua = seeded_users["a"]
    ub = seeded_users["b"]

    # User B cannot access User A's CRM data via orchestrator
    iso = _run_scenario("crm", ub["token"], ua["biz"], "Show customers")
    assert iso.status_code == 403
