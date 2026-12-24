"""Automated tests for Phase 7 Step 4: Intelligent Business Automation Engine."""

import json
import uuid
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete

from app.ai.providers.base import BaseAIProvider
from app.ai.schemas.ai_request import AIProviderGenerateRequest
from app.ai.schemas.ai_response import AIModelInfo, ProviderGenerationResult, StructuredAIOutput
from app.db.session import SessionLocal
from app.main import app
from app.models.governance import AgentExecutionLog, ApprovalRequest
from app.models.user import User

client = TestClient(app)


class _MockAutoAI(BaseAIProvider):
    name = "gemini"
    display_name = "Mock Gemini"

    def is_available(self) -> bool:
        return True

    def availability_reason(self):
        return None

    def list_models(self):
        return [AIModelInfo(id="gemini-2.5-flash", provider="gemini", label="Mock", is_default=True)]

    async def generate(self, request: AIProviderGenerateRequest) -> ProviderGenerationResult:
        if "Intent Classifier" in request.system_instruction:
            raw = json.dumps({
                "intent": "daily_briefing",
                "confidence": 0.94,
                "complexity": "complex",
                "requires_planning": True,
                "explanation": "Run daily briefing automation.",
            })
        elif "Workflow Planner" in request.system_instruction:
            raw = json.dumps({
                "steps": [
                    {
                        "step_number": 1,
                        "title": "Summarize tasks",
                        "description": "Review open tasks",
                        "assigned_agent": "executive_assistant",
                        "depends_on": [],
                        "operation_scope": "internal_read",
                        "requires_approval": False,
                    }
                ]
            })
        else:
            raw = "Consolidated executive automation report generated."
        return ProviderGenerationResult(
            raw_text=raw,
            structured=StructuredAIOutput(message=raw),
            provider="gemini",
            model="gemini-2.5-flash",
        )

    async def stream(self, request: AIProviderGenerateRequest):
        yield "ok"


@pytest.fixture()
def auto_users():
    suffix = uuid.uuid4().hex[:8]
    email_a = f"auto_a_{suffix}@example.com"
    email_b = f"auto_b_{suffix}@example.com"

    ra = client.post(
        "/api/auth/register",
        json={
            "email": email_a,
            "full_name": "Alice Auto",
            "password": "Password123!",
            "business_name": "Alice Auto Co",
        },
    )
    assert ra.status_code == 201
    rb = client.post(
        "/api/auth/register",
        json={
            "email": email_b,
            "full_name": "Bob Auto",
            "password": "Password123!",
            "business_name": "Bob Auto Co",
        },
    )
    assert rb.status_code == 201

    da = ra.json()
    db_b = rb.json()
    yield {
        "a": {
            "token": da["access_token"],
            "user_id": da["user"]["id"],
            "business_id": da["businesses"][0]["id"],
        },
        "b": {
            "token": db_b["access_token"],
            "user_id": db_b["user"]["id"],
            "business_id": db_b["businesses"][0]["id"],
        },
    }

    with SessionLocal() as db:
        for uid in (uuid.UUID(da["user"]["id"]), uuid.UUID(db_b["user"]["id"])):
            db.execute(delete(ApprovalRequest).where(ApprovalRequest.user_id == uid))
            db.execute(delete(AgentExecutionLog).where(AgentExecutionLog.user_id == uid))
            db.execute(delete(User).where(User.id == uid))
        db.commit()


def test_all_five_workflow_templates_and_nl_automation(auto_users):
    user_a = auto_users["a"]
    headers = {"Authorization": f"Bearer {user_a['token']}"}

    tpl_res = client.get("/api/automations/templates", headers=headers)
    assert tpl_res.status_code == 200
    tpl_ids = {t["id"] for t in tpl_res.json()}
    assert {
        "daily_executive_briefing",
        "customer_followup",
        "meeting_preparation",
        "business_performance",
        "daily_task_planning",
    }.issubset(tpl_ids)

    with patch(
        "app.ai.services.provider_manager.provider_manager.resolve_provider_and_model",
        return_value=(_MockAutoAI(), "gemini-2.5-flash"),
    ):
        # Run all 5 templates (covers both parallel and sequential modes)
        for tid in (
            "daily_executive_briefing",
            "customer_followup",
            "meeting_preparation",
            "business_performance",
            "daily_task_planning",
        ):
            r = client.post(
                f"/api/automations/run?business_id={user_a['business_id']}",
                headers=headers,
                json={"instruction": f"Run {tid}", "template_id": tid},
            )
            assert r.status_code == 200
            assert r.json()["intent"] == "multi_step_workflow"
            assert len(r.json()["agent_results"]) >= 2

        # Natural-language automation (no template_id -> LangGraph orchestrator)
        nl = client.post(
            f"/api/automations/run?business_id={user_a['business_id']}",
            headers=headers,
            json={"instruction": "Review today's tasks and prepare my daily briefing"},
        )
        assert nl.status_code == 200
        assert nl.json()["execution_id"]


def test_partial_failure_approvals_duplicate_guard_and_isolation(auto_users):
    user_a = auto_users["a"]
    user_b = auto_users["b"]
    headers_a = {"Authorization": f"Bearer {user_a['token']}"}
    headers_b = {"Authorization": f"Bearer {user_b['token']}"}

    # 1. Partial failure in parallel workflow
    with (
        patch(
            "app.ai.services.provider_manager.provider_manager.resolve_provider_and_model",
            return_value=(_MockAutoAI(), "gemini-2.5-flash"),
        ),
        patch(
            "app.agents.crm.agent.CRMAgent.run",
            side_effect=RuntimeError("Simulated CRM timeout"),
        ),
    ):
        r_part = client.post(
            f"/api/automations/run?business_id={user_a['business_id']}",
            headers=headers_a,
            json={
                "instruction": "Run daily briefing",
                "template_id": "daily_executive_briefing",
                "execution_mode": "parallel",
            },
        )
    assert r_part.status_code == 200
    assert r_part.json()["execution_status"] == "partially_completed"
    exec_id = r_part.json()["execution_id"]

    # 2. Approval required -> Approve -> Duplicate guard (409) -> Reject on another
    with patch(
        "app.ai.services.provider_manager.provider_manager.resolve_provider_and_model",
        return_value=(_MockAutoAI(), "gemini-2.5-flash"),
    ):
        r_prop = client.post(
            f"/api/automations/run?business_id={user_a['business_id']}",
            headers=headers_a,
            json={
                "instruction": "Find overdue customer follow-ups and prepare email drafts",
                "template_id": "customer_followup",
            },
        )
    assert r_prop.status_code == 200
    assert r_prop.json()["approval_required"] is True

    apps = client.get(
        f"/api/automations/approvals?business_id={user_a['business_id']}",
        headers=headers_a,
    ).json()
    assert len(apps) >= 1
    app_id = apps[0]["id"]

    # Cross-user isolation on approval & execution history
    assert (
        client.post(
            f"/api/automations/approvals/{app_id}/approve?business_id={user_a['business_id']}",
            headers=headers_b,
            json={},
        ).status_code
        == 403
    )
    assert (
        client.get(
            f"/api/automations/executions/{exec_id}?business_id={user_a['business_id']}",
            headers=headers_b,
        ).status_code
        == 403
    )

    # Approve once -> succeeds; approve again -> 409 duplicate guard
    ok_app = client.post(
        f"/api/automations/approvals/{app_id}/approve?business_id={user_a['business_id']}",
        headers=headers_a,
        json={},
    )
    assert ok_app.status_code == 200
    dup_app = client.post(
        f"/api/automations/approvals/{app_id}/approve?business_id={user_a['business_id']}",
        headers=headers_a,
        json={},
    )
    assert dup_app.status_code == 409

    # Reject a pending approval
    with SessionLocal() as db:
        pending_rec = ApprovalRequest(
            user_id=uuid.UUID(user_a["user_id"]),
            business_id=uuid.UUID(user_a["business_id"]),
            agent_name="marketing",
            action_type="publish_post",
            risk_level="sensitive",
            summary="Publish LinkedIn launch post",
            status="pending",
        )
        db.add(pending_rec)
        db.commit()
        db.refresh(pending_rec)
        rej_id = str(pending_rec.id)

    rej_res = client.post(
        f"/api/automations/approvals/{rej_id}/reject?business_id={user_a['business_id']}",
        headers=headers_a,
    )
    assert rej_res.status_code == 200
    assert rej_res.json()["status"] == "rejected"

    # Execution history check
    hist = client.get(
        f"/api/automations/executions?business_id={user_a['business_id']}",
        headers=headers_a,
    )
    assert hist.status_code == 200
    assert any(e["id"] == exec_id for e in hist.json())
