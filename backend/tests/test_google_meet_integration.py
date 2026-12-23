"""Automated tests for Phase 6 Step 8: Google Meet Integration."""

import json
import uuid
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete

from app.ai.providers.base import BaseAIProvider
from app.ai.schemas.ai_request import AIProviderGenerateRequest
from app.ai.schemas.ai_response import AIModelInfo, ProviderGenerationResult, StructuredAIOutput
from app.core.security import encrypt_secret
from app.db.session import SessionLocal
from app.integrations.google_calendar_service import extract_meet_conference
from app.main import app
from app.models.governance import AgentExecutionLog, ApprovalRequest, ConnectedIntegration
from app.models.user import User

client = TestClient(app)


class _MockMeetAIProvider(BaseAIProvider):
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
            "summary": "Prepared Google Meet sync with Rahul.",
            "title": "Google Meet with Rahul",
            "start_time": "2026-12-27T15:00:00Z",
            "end_time": "2026-12-27T16:00:00Z",
            "target_event_id": None,
            "location": "Google Meet",
            "missing_fields": [],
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
def meet_users():
    suffix = uuid.uuid4().hex[:8]
    email_a = f"meet_a_{suffix}@example.com"
    email_b = f"meet_b_{suffix}@example.com"

    ra = client.post(
        "/api/auth/register",
        json={
            "email": email_a,
            "full_name": "Alice Meet",
            "password": "Password123!",
            "business_name": "Alice Meet Co",
        },
    )
    assert ra.status_code == 201
    rb = client.post(
        "/api/auth/register",
        json={
            "email": email_b,
            "full_name": "Bob Meet",
            "password": "Password123!",
            "business_name": "Bob Meet Co",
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


def _seed_calendar_with_events_scope(user_id: str, business_id: str):
    with SessionLocal() as db:
        db.add(
            ConnectedIntegration(
                user_id=uuid.UUID(user_id),
                business_id=uuid.UUID(business_id),
                provider="google_calendar",
                account_email="alice@gmail.com",
                status="connected",
                encrypted_credentials=encrypt_secret(
                    json.dumps({"access_token": "tok_meet", "refresh_token": "ref_meet"})
                ),
                scopes=[
                    "https://www.googleapis.com/auth/calendar.readonly",
                    "https://www.googleapis.com/auth/calendar.events",
                ],
                expires_at=datetime.now(timezone.utc) + timedelta(hours=1),
            )
        )
        db.commit()


def test_extract_meet_conference_statuses():
    # Success via entryPoints
    link, st, cid = extract_meet_conference({
        "conferenceData": {
            "conferenceId": "abc-defg-hij",
            "createRequest": {"status": {"statusCode": "success"}},
            "entryPoints": [{"entryPointType": "video", "uri": "https://meet.google.com/abc-defg-hij"}],
        }
    })
    assert link == "https://meet.google.com/abc-defg-hij"
    assert st == "success"
    assert cid == "abc-defg-hij"

    # Pending
    link_p, st_p, _ = extract_meet_conference({
        "conferenceData": {"createRequest": {"status": {"statusCode": "pending"}}}
    })
    assert link_p is None
    assert st_p == "pending"


def test_meet_creation_unique_request_ids_failure_and_existing_preservation(meet_users):
    user_a = meet_users["a"]
    user_b = meet_users["b"]
    headers_a = {"Authorization": f"Bearer {user_a['token']}"}
    headers_b = {"Authorization": f"Bearer {user_b['token']}"}

    _seed_calendar_with_events_scope(user_a["user_id"], user_a["business_id"])

    empty_list = MagicMock(status_code=200)
    empty_list.json.return_value = {"timeZone": "UTC", "items": []}
    mock_client = AsyncMock()
    mock_client.get = AsyncMock(return_value=empty_list)
    mock_client.__aenter__ = AsyncMock(return_value=mock_client)
    mock_client.__aexit__ = AsyncMock(return_value=False)

    # 1. AI Meet scheduling sets add_meeting_link=True
    with (
        patch("app.integrations.google_calendar_service.httpx.AsyncClient", return_value=mock_client),
        patch(
            "app.ai.services.provider_manager.provider_manager.resolve_provider_and_model",
            return_value=(_MockMeetAIProvider(), "gemini-2.5-flash"),
        ),
    ):
        ai_res = client.post(
            f"/api/integrations/google/calendar/ai-schedule?business_id={user_a['business_id']}",
            headers=headers_a,
            json={"instruction": "Schedule a Google Meet with Rahul tomorrow at 3 PM"},
        )
    assert ai_res.status_code == 200
    assert ai_res.json()["proposed_event"]["add_meeting_link"] is True

    # 2. Request two separate Meet events and verify unique requestIds + conferenceDataVersion=1
    with patch("app.integrations.google_calendar_service.httpx.AsyncClient", return_value=mock_client):
        req1 = client.post(
            f"/api/integrations/google/calendar/events/request-create?business_id={user_a['business_id']}",
            headers=headers_a,
            json={
                "title": "Client Meet 1",
                "start_time": "2026-12-27T10:00:00Z",
                "end_time": "2026-12-27T11:00:00Z",
                "add_meeting_link": True,
            },
        ).json()
        req2 = client.post(
            f"/api/integrations/google/calendar/events/request-create?business_id={user_a['business_id']}",
            headers=headers_a,
            json={
                "title": "Client Meet 2",
                "start_time": "2026-12-27T12:00:00Z",
                "end_time": "2026-12-27T13:00:00Z",
                "add_meeting_link": True,
            },
        ).json()

    # Cross-user isolation
    iso = client.post(
        f"/api/integrations/google/calendar/approvals/{req1['approval_id']}/approve?business_id={user_a['business_id']}",
        headers=headers_b,
        json={"action_hash": req1["action_hash"]},
    )
    assert iso.status_code == 403

    ok_meet_resp = MagicMock(status_code=200)
    ok_meet_resp.json.return_value = {
        "id": "evt_meet_1",
        "htmlLink": "https://calendar.google.com/e/m1",
        "hangoutLink": "https://meet.google.com/xyz-1234-abc",
        "conferenceData": {
            "conferenceId": "xyz-1234-abc",
            "createRequest": {"status": {"statusCode": "success"}},
            "entryPoints": [{"entryPointType": "video", "uri": "https://meet.google.com/xyz-1234-abc"}],
        },
    }
    fail_meet_resp = MagicMock(status_code=200)
    fail_meet_resp.json.return_value = {
        "id": "evt_meet_2",
        "conferenceData": {"createRequest": {"status": {"statusCode": "failure"}}},
    }

    mock_client.post = AsyncMock(side_effect=[ok_meet_resp, fail_meet_resp])
    with patch("app.integrations.google_calendar_service.httpx.AsyncClient", return_value=mock_client):
        exec1 = client.post(
            f"/api/integrations/google/calendar/approvals/{req1['approval_id']}/approve?business_id={user_a['business_id']}",
            headers=headers_a,
            json={"action_hash": req1["action_hash"]},
        )
        assert exec1.status_code == 200
        assert exec1.json()["meet_link"] == "https://meet.google.com/xyz-1234-abc"
        assert exec1.json()["conference_status"] == "success"

        # Duplicate execution blocked (409)
        dup = client.post(
            f"/api/integrations/google/calendar/approvals/{req1['approval_id']}/approve?business_id={user_a['business_id']}",
            headers=headers_a,
            json={"action_hash": req1["action_hash"]},
        )
        assert dup.status_code == 409

        # Failed conference creation returns 502
        exec2 = client.post(
            f"/api/integrations/google/calendar/approvals/{req2['approval_id']}/approve?business_id={user_a['business_id']}",
            headers=headers_a,
            json={"action_hash": req2["action_hash"]},
        )
        assert exec2.status_code == 502

    # Verify two distinct requestIds were sent
    call_1_req_id = mock_client.post.call_args_list[0].kwargs["json"]["conferenceData"]["createRequest"]["requestId"]
    call_2_req_id = mock_client.post.call_args_list[1].kwargs["json"]["conferenceData"]["createRequest"]["requestId"]
    assert call_1_req_id != call_2_req_id
    assert mock_client.post.call_args_list[0].kwargs["params"]["conferenceDataVersion"] == 1

    # 3. Existing Meet link preservation (refuses to overwrite with 409)
    has_meet_detail = MagicMock(status_code=200)
    has_meet_detail.json.return_value = {
        "id": "evt_meet_1",
        "summary": "Client Meet 1",
        "start": {"dateTime": "2026-12-27T10:00:00Z"},
        "end": {"dateTime": "2026-12-27T11:00:00Z"},
        "hangoutLink": "https://meet.google.com/xyz-1234-abc",
        "etag": '"etag_m1"',
    }
    mock_client.get = AsyncMock(return_value=has_meet_detail)
    with patch("app.integrations.google_calendar_service.httpx.AsyncClient", return_value=mock_client):
        preserve = client.post(
            f"/api/integrations/google/calendar/events/evt_meet_1/request-update?business_id={user_a['business_id']}",
            headers=headers_a,
            json={"add_meeting_link": True},
        )
    assert preserve.status_code == 409
