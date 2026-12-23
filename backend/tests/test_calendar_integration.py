"""Automated tests for Phase 6 Step 2: Google Calendar Integration (Read-Only)."""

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
from app.core.security import decrypt_secret, encrypt_secret
from app.db.session import SessionLocal
from app.integrations.google_calendar_service import detect_schedule_conflicts
from app.integrations.schemas import GoogleCalendarEventSummary
from app.main import app
from app.models.governance import ConnectedIntegration
from app.models.user import User

client = TestClient(app)


class _MockCalendarProvider(BaseAIProvider):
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
                "intent": "calendar_management",
                "confidence": 0.97,
                "complexity": "simple",
                "requires_planning": False,
                "explanation": "Check Google Calendar schedule and conflicts.",
            })
        else:
            raw = "Schedule Summary: 2 meetings today with 1 overlapping conflict detected."
        return ProviderGenerationResult(
            raw_text=raw,
            structured=StructuredAIOutput(message=raw),
            provider="gemini",
            model="gemini-2.5-flash",
        )

    async def stream(self, request: AIProviderGenerateRequest):
        yield "ok"


@pytest.fixture()
def calendar_users():
    suffix = uuid.uuid4().hex[:8]
    email_a = f"cal_a_{suffix}@example.com"
    email_b = f"cal_b_{suffix}@example.com"

    ra = client.post(
        "/api/auth/register",
        json={
            "email": email_a,
            "full_name": "Alice Calendar",
            "password": "Password123!",
            "business_name": "Alice Calendar Co",
        },
    )
    assert ra.status_code == 201
    rb = client.post(
        "/api/auth/register",
        json={
            "email": email_b,
            "full_name": "Bob Calendar",
            "password": "Password123!",
            "business_name": "Bob Calendar Co",
        },
    )
    assert rb.status_code == 201

    data_a = ra.json()
    data_b = rb.json()
    yield {
        "a": {
            "token": data_a["access_token"],
            "user_id": data_a["user"]["id"],
            "business_id": data_a["businesses"][0]["id"],
            "email": email_a,
        },
        "b": {
            "token": data_b["access_token"],
            "user_id": data_b["user"]["id"],
            "business_id": data_b["businesses"][0]["id"],
            "email": email_b,
        },
    }

    with SessionLocal() as db:
        for uid in (uuid.UUID(data_a["user"]["id"]), uuid.UUID(data_b["user"]["id"])):
            db.execute(delete(ConnectedIntegration).where(ConnectedIntegration.user_id == uid))
            db.execute(delete(User).where(User.id == uid))
        db.commit()


def _seed_calendar_connection(user_id: str, business_id: str, account_email: str = "alice@gmail.com"):
    with SessionLocal() as db:
        rec = ConnectedIntegration(
            user_id=uuid.UUID(user_id),
            business_id=uuid.UUID(business_id),
            provider="google_calendar",
            account_email=account_email,
            status="connected",
            encrypted_credentials=encrypt_secret(
                json.dumps({
                    "access_token": "mock_cal_access",
                    "refresh_token": "mock_cal_refresh",
                })
            ),
            scopes=["https://www.googleapis.com/auth/calendar.readonly"],
            expires_at=datetime.now(timezone.utc) + timedelta(hours=1),
        )
        db.add(rec)
        db.commit()


def test_calendar_oauth_connect_url_and_invalid_state(calendar_users):
    user_a = calendar_users["a"]
    headers = {"Authorization": f"Bearer {user_a['token']}"}

    with (
        patch("app.core.config.settings.google_client_id", "test-client-id"),
        patch("app.core.config.settings.google_client_secret", "test-client-secret"),
    ):
        res = client.get(
            f"/api/integrations/google/calendar/connect?business_id={user_a['business_id']}",
            headers=headers,
        )
    assert res.status_code == 200
    body = res.json()
    assert "calendar.readonly" in body["authorization_url"]
    assert "include_granted_scopes=true" in body["authorization_url"]
    assert body["state"]

    # Invalid OAuth state is rejected with 400
    bad_cb = client.get(
        "/api/integrations/google/callback?code=abc&state=not-a-valid-jwt",
        follow_redirects=False,
    )
    assert bad_cb.status_code == 400


def test_calendar_oauth_callback_preserves_gmail(calendar_users):
    user_a = calendar_users["a"]
    headers = {"Authorization": f"Bearer {user_a['token']}"}

    # Seed existing Gmail connection first
    with SessionLocal() as db:
        gmail_rec = ConnectedIntegration(
            user_id=uuid.UUID(user_a["user_id"]),
            business_id=uuid.UUID(user_a["business_id"]),
            provider="gmail",
            account_email="alice@gmail.com",
            status="connected",
            encrypted_credentials=encrypt_secret(json.dumps({"access_token": "gmail_tok"})),
            scopes=["https://www.googleapis.com/auth/gmail.readonly"],
            expires_at=datetime.now(timezone.utc) + timedelta(hours=1),
        )
        db.add(gmail_rec)
        db.commit()

    with (
        patch("app.core.config.settings.google_client_id", "test-client-id"),
        patch("app.core.config.settings.google_client_secret", "test-client-secret"),
    ):
        connect_res = client.get(
            f"/api/integrations/google/calendar/connect?business_id={user_a['business_id']}",
            headers=headers,
        )
        state = connect_res.json()["state"]

        with (
            patch(
                "app.integrations.google_oauth.exchange_code_for_tokens",
                new=AsyncMock(
                    return_value={
                        "access_token": "new_cal_tok",
                        "refresh_token": "new_cal_ref",
                        "expires_in": 3600,
                        "scope": "https://www.googleapis.com/auth/calendar.readonly",
                    }
                ),
            ),
            patch(
                "app.integrations.google_oauth.fetch_calendar_profile_email",
                new=AsyncMock(return_value="alice@gmail.com"),
            ),
        ):
            cb_res = client.get(
                f"/api/integrations/google/callback?code=auth_code_123&state={state}",
                follow_redirects=False,
            )

    assert cb_res.status_code in (302, 307)
    assert "calendar=connected" in cb_res.headers["location"]

    # Verify both gmail and google_calendar exist independently and tokens are encrypted
    with SessionLocal() as db:
        rows = db.scalars(
            select(ConnectedIntegration).where(
                ConnectedIntegration.user_id == uuid.UUID(user_a["user_id"])
            )
        ).all()
        by_provider = {r.provider: r for r in rows}
        assert "gmail" in by_provider
        assert "google_calendar" in by_provider
        assert by_provider["gmail"].status == "connected"
        assert by_provider["google_calendar"].status == "connected"
        assert "new_cal_tok" not in by_provider["google_calendar"].encrypted_credentials
        decrypted = json.loads(decrypt_secret(by_provider["google_calendar"].encrypted_credentials))
        assert decrypted["access_token"] == "new_cal_tok"


def test_calendar_disconnected_and_conflict_detection(calendar_users):
    user_a = calendar_users["a"]
    headers = {"Authorization": f"Bearer {user_a['token']}"}

    # Disconnected status & events check
    st = client.get(
        f"/api/integrations/google/calendar/status?business_id={user_a['business_id']}",
        headers=headers,
    )
    assert st.status_code == 200
    assert st.json()["connected"] is False

    ev_err = client.get(
        f"/api/integrations/google/calendar/events?business_id={user_a['business_id']}",
        headers=headers,
    )
    assert ev_err.status_code == 400

    # Pure unit test for conflict detection
    e1 = GoogleCalendarEventSummary(
        id="e1",
        title="Leadership Sync",
        start_time="2026-12-23T09:00:00Z",
        end_time="2026-12-23T10:00:00Z",
        all_day=False,
        location="Meet",
        status="confirmed",
        attendees=[],
    )
    e2 = GoogleCalendarEventSummary(
        id="e2",
        title="Vendor Review",
        start_time="2026-12-23T09:30:00Z",
        end_time="2026-12-23T10:30:00Z",
        all_day=False,
        location="Zoom",
        status="confirmed",
        attendees=[],
    )
    e3 = GoogleCalendarEventSummary(
        id="e3",
        title="Lunch",
        start_time="2026-12-23T12:00:00Z",
        end_time="2026-12-23T13:00:00Z",
        all_day=False,
        location="",
        status="confirmed",
        attendees=[],
    )
    conflicts = detect_schedule_conflicts([e1, e2, e3])
    assert len(conflicts) == 1
    assert e1.has_conflict is True
    assert e2.has_conflict is True
    assert e3.has_conflict is False


def test_calendar_events_list_detail_isolation_and_disconnect(calendar_users):
    user_a = calendar_users["a"]
    user_b = calendar_users["b"]
    headers_a = {"Authorization": f"Bearer {user_a['token']}"}
    headers_b = {"Authorization": f"Bearer {user_b['token']}"}

    _seed_calendar_connection(user_a["user_id"], user_a["business_id"])

    mock_list_resp = MagicMock()
    mock_list_resp.status_code = 200
    mock_list_resp.json.return_value = {
        "timeZone": "UTC",
        "nextPageToken": "page_2_tok",
        "items": [
            {
                "id": "evt_1",
                "summary": "Board Prep",
                "start": {"dateTime": "2026-12-23T10:00:00Z", "timeZone": "UTC"},
                "end": {"dateTime": "2026-12-23T11:00:00Z", "timeZone": "UTC"},
                "location": "Google Meet",
                "status": "confirmed",
                "attendees": [{"email": "cfo@company.com", "displayName": "CFO", "responseStatus": "accepted"}],
            },
            {
                "id": "evt_2",
                "summary": "Client Pitch",
                "start": {"dateTime": "2026-12-23T10:30:00Z", "timeZone": "UTC"},
                "end": {"dateTime": "2026-12-23T11:30:00Z", "timeZone": "UTC"},
                "location": "Zoom",
                "status": "confirmed",
                "attendees": [],
            },
        ],
    }

    mock_detail_resp = MagicMock()
    mock_detail_resp.status_code = 200
    mock_detail_resp.json.return_value = {
        "id": "evt_1",
        "summary": "Board Prep",
        "description": "Review Q4 numbers.",
        "start": {"dateTime": "2026-12-23T10:00:00Z", "timeZone": "UTC"},
        "end": {"dateTime": "2026-12-23T11:00:00Z", "timeZone": "UTC"},
        "location": "Google Meet",
        "status": "confirmed",
        "organizer": {"email": "alice@gmail.com"},
        "htmlLink": "https://calendar.google.com/event?eid=evt_1",
        "attendees": [{"email": "cfo@company.com", "displayName": "CFO", "responseStatus": "accepted"}],
    }

    mock_client = AsyncMock()
    mock_client.get = AsyncMock(side_effect=[mock_list_resp, mock_detail_resp])
    mock_client.__aenter__ = AsyncMock(return_value=mock_client)
    mock_client.__aexit__ = AsyncMock(return_value=False)

    with patch("app.integrations.google_calendar_service.httpx.AsyncClient", return_value=mock_client):
        res = client.get(
            f"/api/integrations/google/calendar/events?today_only=true&business_id={user_a['business_id']}",
            headers=headers_a,
        )
        assert res.status_code == 200
        data = res.json()
        assert len(data["events"]) == 2
        assert data["conflict_count"] == 1
        assert data["next_page_token"] == "page_2_tok"
        assert data["events"][0]["has_conflict"] is True

        detail_res = client.get(
            f"/api/integrations/google/calendar/events/evt_1?business_id={user_a['business_id']}",
            headers=headers_a,
        )
        assert detail_res.status_code == 200
        assert detail_res.json()["description"] == "Review Q4 numbers."

    # Cross-user isolation: User B cannot access User A's business calendar
    iso_res = client.get(
        f"/api/integrations/google/calendar/events?business_id={user_a['business_id']}",
        headers=headers_b,
    )
    assert iso_res.status_code == 403

    # Disconnect User A
    with patch("app.integrations.google_oauth.httpx.AsyncClient") as revoke_cls:
        revoke_inst = MagicMock()
        revoke_inst.post = AsyncMock(return_value=MagicMock(status_code=200))
        revoke_cls.return_value.__aenter__ = AsyncMock(return_value=revoke_inst)
        revoke_cls.return_value.__aexit__ = AsyncMock(return_value=None)
        disc = client.delete(
            f"/api/integrations/google/calendar/disconnect?business_id={user_a['business_id']}",
            headers=headers_a,
        )
    assert disc.status_code == 200
    assert disc.json()["connected"] is False


def test_calendar_scheduler_agent_with_live_google_calendar(calendar_users):
    user_a = calendar_users["a"]
    headers = {"Authorization": f"Bearer {user_a['token']}"}
    _seed_calendar_connection(user_a["user_id"], user_a["business_id"])

    mock_list_resp = MagicMock()
    mock_list_resp.status_code = 200
    mock_list_resp.json.return_value = {
        "timeZone": "UTC",
        "items": [
            {
                "id": "evt_live_1",
                "summary": "Executive Standup",
                "start": {"dateTime": "2026-12-23T09:00:00Z"},
                "end": {"dateTime": "2026-12-23T09:30:00Z"},
                "status": "confirmed",
            }
        ],
    }
    mock_client = AsyncMock()
    mock_client.get = AsyncMock(return_value=mock_list_resp)
    mock_client.__aenter__ = AsyncMock(return_value=mock_client)
    mock_client.__aexit__ = AsyncMock(return_value=False)

    mock_provider = _MockCalendarProvider()
    with (
        patch("app.integrations.google_calendar_service.httpx.AsyncClient", return_value=mock_client),
        patch(
            "app.ai.services.provider_manager.provider_manager.resolve_provider_and_model",
            return_value=(mock_provider, "gemini-2.5-flash"),
        ),
    ):
        res = client.post(
            f"/api/orchestrator/run?business_id={user_a['business_id']}",
            headers=headers,
            json={"message": "Check my Google Calendar meetings for today"},
        )
    assert res.status_code == 200
    body = res.json()
    assert body["intent"] == "calendar_management"
    assert "calendar_scheduler" in body["selected_agents"]
    assert body["agent_results"][0]["status"] == "completed"
    assert body["agent_results"][0]["data"]["google_calendar_connected"] is True
    assert body["agent_results"][0]["data"]["event_count"] == 1
