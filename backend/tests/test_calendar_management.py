"""Automated tests for Phase 6 Step 6: Google Calendar Event Creation & Scheduling."""

import json
import uuid
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete, select

from app.ai.providers.base import BaseAIProvider
from app.ai.schemas.ai_request import AIProviderGenerateRequest
from app.ai.schemas.ai_response import AIModelInfo, ProviderGenerationResult, StructuredAIOutput
from app.core.security import encrypt_secret
from app.db.session import SessionLocal
from app.main import app
from app.models.governance import AgentExecutionLog, ApprovalRequest, ConnectedIntegration
from app.models.user import User

client = TestClient(app)


class _MockCalAIProvider(BaseAIProvider):
    name = "gemini"
    display_name = "Mock Gemini"

    def is_available(self) -> bool:
        return True

    def availability_reason(self):
        return None

    def list_models(self):
        return [AIModelInfo(id="gemini-2.5-flash", provider="gemini", label="Mock", is_default=True)]

    async def generate(self, request: AIProviderGenerateRequest) -> ProviderGenerationResult:
        raw = json.dumps({
            "operation": "create",
            "summary": "Proposed 1-hour sync with Rahul at 15:00 Asia/Kolkata.",
            "title": "Sync with Rahul",
            "start_time": "2026-12-25T15:00:00+05:30",
            "end_time": "2026-12-25T16:00:00+05:30",
            "target_event_id": None,
            "location": "Google Meet",
            "missing_fields": ["Rahul's email address"],
        })
        return ProviderGenerationResult(
            raw_text=raw,
            structured=StructuredAIOutput(message=raw),
            provider="gemini",
            model="gemini-2.5-flash",
        )

    async def stream(self, request: AIProviderGenerateRequest):
        yield "ok"


@pytest.fixture()
def cal_mgmt_users():
    suffix = uuid.uuid4().hex[:8]
    email_a = f"cmgmt_a_{suffix}@example.com"
    email_b = f"cmgmt_b_{suffix}@example.com"

    ra = client.post(
        "/api/auth/register",
        json={
            "email": email_a,
            "full_name": "Alice CalMgmt",
            "password": "Password123!",
            "business_name": "Alice CalMgmt Co",
        },
    )
    assert ra.status_code == 201
    rb = client.post(
        "/api/auth/register",
        json={
            "email": email_b,
            "full_name": "Bob CalMgmt",
            "password": "Password123!",
            "business_name": "Bob CalMgmt Co",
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
            db.execute(delete(AgentExecutionLog).where(AgentExecutionLog.user_id == uid))
            db.execute(delete(ApprovalRequest).where(ApprovalRequest.user_id == uid))
            db.execute(delete(ConnectedIntegration).where(ConnectedIntegration.user_id == uid))
            db.execute(delete(User).where(User.id == uid))
        db.commit()


def _seed_calendar(user_id: str, business_id: str, *, include_events: bool = True):
    scopes = ["https://www.googleapis.com/auth/calendar.readonly"]
    if include_events:
        scopes.append("https://www.googleapis.com/auth/calendar.events")
    with SessionLocal() as db:
        rec = ConnectedIntegration(
            user_id=uuid.UUID(user_id),
            business_id=uuid.UUID(business_id),
            provider="google_calendar",
            account_email="alice@gmail.com",
            status="connected",
            encrypted_credentials=encrypt_secret(
                json.dumps({"access_token": "tok_cal", "refresh_token": "ref_cal"})
            ),
            scopes=scopes,
            expires_at=datetime.now(timezone.utc) + timedelta(hours=1),
        )
        db.add(rec)
        db.commit()


def test_calendar_incremental_oauth_and_ai_schedule(cal_mgmt_users):
    user_a = cal_mgmt_users["a"]
    headers = {"Authorization": f"Bearer {user_a['token']}"}

    with (
        patch("app.core.config.settings.google_client_id", "test-client-id"),
        patch("app.core.config.settings.google_client_secret", "test-client-secret"),
    ):
        res = client.get(
            f"/api/integrations/google/calendar/connect?include_events=true&business_id={user_a['business_id']}",
            headers=headers,
        )
    assert res.status_code == 200
    assert "calendar.events" in res.json()["authorization_url"]
    assert "calendar.readonly" in res.json()["authorization_url"]

    _seed_calendar(user_a["user_id"], user_a["business_id"], include_events=True)
    list_resp = MagicMock(status_code=200)
    list_resp.json.return_value = {
        "timeZone": "Asia/Kolkata",
        "items": [
            {
                "id": "existing_1",
                "summary": "Investor Call",
                "start": {"dateTime": "2026-12-25T15:00:00+05:30"},
                "end": {"dateTime": "2026-12-25T16:00:00+05:30"},
                "status": "confirmed",
            }
        ],
    }
    mock_client = AsyncMock()
    mock_client.get = AsyncMock(return_value=list_resp)
    mock_client.__aenter__ = AsyncMock(return_value=mock_client)
    mock_client.__aexit__ = AsyncMock(return_value=False)

    with (
        patch("app.integrations.google_calendar_service.httpx.AsyncClient", return_value=mock_client),
        patch(
            "app.ai.services.provider_manager.provider_manager.resolve_provider_and_model",
            return_value=(_MockCalAIProvider(), "gemini-2.5-flash"),
        ),
    ):
        ai_res = client.post(
            f"/api/integrations/google/calendar/ai-schedule?business_id={user_a['business_id']}",
            headers=headers,
            json={"instruction": "Schedule a meeting with Rahul tomorrow at 3 PM", "time_zone": "Asia/Kolkata"},
        )
    assert ai_res.status_code == 200
    data = ai_res.json()
    assert data["operation"] == "create"
    assert len(data["conflicts"]) == 1
    assert len(data["suggested_slots"]) >= 1


def test_calendar_create_update_cancel_and_guards(cal_mgmt_users):
    user_a = cal_mgmt_users["a"]
    user_b = cal_mgmt_users["b"]
    headers_a = {"Authorization": f"Bearer {user_a['token']}"}
    headers_b = {"Authorization": f"Bearer {user_b['token']}"}

    # Seed WITHOUT calendar.events scope first
    _seed_calendar(user_a["user_id"], user_a["business_id"], include_events=False)

    empty_list = MagicMock(status_code=200)
    empty_list.json.return_value = {"timeZone": "UTC", "items": []}
    mock_client = AsyncMock()
    mock_client.get = AsyncMock(return_value=empty_list)
    mock_client.__aenter__ = AsyncMock(return_value=mock_client)
    mock_client.__aexit__ = AsyncMock(return_value=False)

    with patch("app.integrations.google_calendar_service.httpx.AsyncClient", return_value=mock_client):
        req_c = client.post(
            f"/api/integrations/google/calendar/events/request-create?business_id={user_a['business_id']}",
            headers=headers_a,
            json={
                "title": "Product Roadmap",
                "start_time": "2026-12-26T10:00:00Z",
                "end_time": "2026-12-26T11:00:00Z",
                "time_zone": "UTC",
                "attendees": ["lead@company.com"],
                "add_meeting_link": True,
            },
        )
    assert req_c.status_code == 200
    app_create = req_c.json()
    assert app_create["status"] == "pending"

    # Cross-user isolation
    iso = client.post(
        f"/api/integrations/google/calendar/approvals/{app_create['approval_id']}/approve?business_id={user_a['business_id']}",
        headers=headers_b,
        json={"action_hash": app_create["action_hash"]},
    )
    assert iso.status_code == 403

    # Modified hash rejected (409)
    bad_hash = client.post(
        f"/api/integrations/google/calendar/approvals/{app_create['approval_id']}/approve?business_id={user_a['business_id']}",
        headers=headers_a,
        json={"action_hash": "tampered_hash"},
    )
    assert bad_hash.status_code == 409

    # Missing calendar.events scope blocks execution (403)
    no_scope = client.post(
        f"/api/integrations/google/calendar/approvals/{app_create['approval_id']}/approve?business_id={user_a['business_id']}",
        headers=headers_a,
        json={"action_hash": app_create["action_hash"]},
    )
    assert no_scope.status_code == 403

    # Grant calendar.events scope and test create -> duplicate guard -> update -> concurrent etag -> cancel -> reject
    with SessionLocal() as db:
        rec = db.scalar(
            select(ConnectedIntegration).where(
                ConnectedIntegration.user_id == uuid.UUID(user_a["user_id"]),
                ConnectedIntegration.provider == "google_calendar",
            )
        )
        rec.scopes = [
            "https://www.googleapis.com/auth/calendar.readonly",
            "https://www.googleapis.com/auth/calendar.events",
        ]
        db.commit()

    with patch("app.integrations.google_calendar_service.httpx.AsyncClient", return_value=mock_client):
        req_c2 = client.post(
            f"/api/integrations/google/calendar/events/request-create?business_id={user_a['business_id']}",
            headers=headers_a,
            json={
                "title": "Product Roadmap",
                "start_time": "2026-12-26T10:00:00Z",
                "end_time": "2026-12-26T11:00:00Z",
                "time_zone": "UTC",
            },
        ).json()

    created_resp = MagicMock(status_code=200)
    created_resp.json.return_value = {"id": "g_evt_1", "htmlLink": "https://calendar.google.com/e/1"}
    mock_client.post = AsyncMock(return_value=created_resp)
    with patch("app.integrations.google_calendar_service.httpx.AsyncClient", return_value=mock_client):
        exec_c = client.post(
            f"/api/integrations/google/calendar/approvals/{req_c2['approval_id']}/approve?business_id={user_a['business_id']}",
            headers=headers_a,
            json={"action_hash": req_c2["action_hash"]},
        )
    assert exec_c.status_code == 200
    assert exec_c.json()["status"] == "executed"
    assert exec_c.json()["google_event_id"] == "g_evt_1"

    # Duplicate execution blocked (409)
    dup_c = client.post(
        f"/api/integrations/google/calendar/approvals/{req_c2['approval_id']}/approve?business_id={user_a['business_id']}",
        headers=headers_a,
        json={"action_hash": req_c2["action_hash"]},
    )
    assert dup_c.status_code == 409

    # Request update + concurrent etag mismatch check
    detail_v1 = MagicMock(status_code=200)
    detail_v1.json.return_value = {
        "id": "g_evt_1",
        "summary": "Product Roadmap",
        "start": {"dateTime": "2026-12-26T10:00:00Z"},
        "end": {"dateTime": "2026-12-26T11:00:00Z"},
        "etag": '"etag_v1"',
    }
    detail_v2 = MagicMock(status_code=200)
    detail_v2.json.return_value = {
        "id": "g_evt_1",
        "summary": "Product Roadmap",
        "start": {"dateTime": "2026-12-26T10:00:00Z"},
        "end": {"dateTime": "2026-12-26T11:00:00Z"},
        "etag": '"etag_v2_modified"',
    }
    mock_client.get = AsyncMock(side_effect=[detail_v1, empty_list, detail_v2])
    with patch("app.integrations.google_calendar_service.httpx.AsyncClient", return_value=mock_client):
        req_u = client.post(
            f"/api/integrations/google/calendar/events/g_evt_1/request-update?business_id={user_a['business_id']}",
            headers=headers_a,
            json={"title": "Product Roadmap v2"},
        ).json()
        conc = client.post(
            f"/api/integrations/google/calendar/approvals/{req_u['approval_id']}/approve?business_id={user_a['business_id']}",
            headers=headers_a,
            json={"action_hash": req_u["action_hash"]},
        )
    assert conc.status_code == 409

    # Cancel request + reject prevents execution
    mock_client.get = AsyncMock(return_value=detail_v1)
    with patch("app.integrations.google_calendar_service.httpx.AsyncClient", return_value=mock_client):
        req_del = client.post(
            f"/api/integrations/google/calendar/events/g_evt_1/request-cancel?business_id={user_a['business_id']}",
            headers=headers_a,
            json={"send_updates": "all"},
        ).json()
    rej = client.post(
        f"/api/integrations/google/calendar/approvals/{req_del['approval_id']}/reject?business_id={user_a['business_id']}",
        headers=headers_a,
    )
    assert rej.status_code == 200
    assert rej.json()["status"] == "rejected"
