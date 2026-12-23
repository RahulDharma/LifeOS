"""Automated tests for Phase 6 Step 1: Gmail OAuth 2.0 Integration."""

import base64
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
from app.integrations.gmail_service import sanitize_email_html
from app.main import app
from app.models.governance import ConnectedIntegration
from app.models.user import User

client = TestClient(app)


def _b64(text: str) -> str:
    return base64.urlsafe_b64encode(text.encode("utf-8")).decode("ascii").rstrip("=")


class _MockCommProvider(BaseAIProvider):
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
                "intent": "email_management",
                "confidence": 0.96,
                "complexity": "simple",
                "requires_planning": False,
                "explanation": "Summarize unread Gmail messages.",
            })
        else:
            raw = "Inbox Summary: 1 unread urgent email from Elena Vance regarding Q1 Pricing."
        return ProviderGenerationResult(
            raw_text=raw,
            structured=StructuredAIOutput(message=raw),
            provider="gemini",
            model="gemini-2.5-flash",
        )

    async def stream(self, request: AIProviderGenerateRequest):
        yield "ok"


@pytest.fixture()
def gmail_users():
    suffix = uuid.uuid4().hex[:8]
    email_a = f"gmail_a_{suffix}@example.com"
    email_b = f"gmail_b_{suffix}@example.com"

    ra = client.post(
        "/api/auth/register",
        json={
            "email": email_a,
            "full_name": "Alice Gmail",
            "password": "Password123!",
            "business_name": "Alice Gmail Co",
        },
    )
    assert ra.status_code == 201
    rb = client.post(
        "/api/auth/register",
        json={
            "email": email_b,
            "full_name": "Bob Gmail",
            "password": "Password123!",
            "business_name": "Bob Gmail Co",
        },
    )
    assert rb.status_code == 201

    yield {
        "a": {
            "token": ra.json()["access_token"],
            "biz": ra.json()["businesses"][0]["id"],
            "uid": ra.json()["user"]["id"],
        },
        "b": {
            "token": rb.json()["access_token"],
            "biz": rb.json()["businesses"][0]["id"],
            "uid": rb.json()["user"]["id"],
        },
    }

    db = SessionLocal()
    try:
        db.execute(delete(User).where(User.email.in_([email_a, email_b])))
        db.commit()
    finally:
        db.close()


def test_01_token_encryption_and_html_sanitization():
    secret = "ya29.super-secret-access-token"
    encrypted = encrypt_secret(secret)
    assert encrypted != secret
    assert secret not in encrypted
    assert decrypt_secret(encrypted) == secret

    dirty = '<p onclick="alert(1)">Hello</p><script>evil()</script><a href="javascript:steal()">x</a>'
    clean = sanitize_email_html(dirty)
    assert "<script" not in clean.lower()
    assert "onclick" not in clean.lower()
    assert "javascript:" not in clean.lower()


def test_02_oauth_connect_and_invalid_state(gmail_users):
    u = gmail_users["a"]
    with patch("app.integrations.google_oauth.settings.google_client_id", "test-client-id"), patch(
        "app.integrations.google_oauth.settings.google_client_secret", "test-client-secret"
    ), patch(
        "app.integrations.google_oauth.settings.google_redirect_uri",
        "http://localhost:8000/api/integrations/google/callback",
    ):
        res = client.get(
            f"/api/integrations/google/connect?business_id={u['biz']}",
            headers={"Authorization": f"Bearer {u['token']}"},
        )
        assert res.status_code == 200
        url = res.json()["authorization_url"]
        assert "https://accounts.google.com/o/oauth2/v2/auth" in url
        assert "gmail.readonly" in url
        assert "state=" in url

        bad_cb = client.get("/api/integrations/google/callback?code=abc&state=tampered-state&format=json")
        assert bad_cb.status_code == 400


def test_03_oauth_callback_encrypted_storage_and_status(gmail_users):
    u = gmail_users["a"]
    with patch("app.integrations.google_oauth.settings.google_client_id", "test-client-id"), patch(
        "app.integrations.google_oauth.settings.google_client_secret", "test-client-secret"
    ), patch(
        "app.integrations.google_oauth.settings.google_redirect_uri",
        "http://localhost:8000/api/integrations/google/callback",
    ):
        conn = client.get(
            f"/api/integrations/google/connect?business_id={u['biz']}",
            headers={"Authorization": f"Bearer {u['token']}"},
        )
        state = conn.json()["state"]

        with patch(
            "app.integrations.google_oauth.exchange_code_for_tokens",
            new=AsyncMock(
                return_value={
                    "access_token": "ya29.mock-access",
                    "refresh_token": "1//mock-refresh",
                    "expires_in": 3600,
                }
            ),
        ), patch(
            "app.integrations.google_oauth.fetch_gmail_profile_email",
            new=AsyncMock(return_value="alice.founder@gmail.com"),
        ):
            cb = client.get(
                f"/api/integrations/google/callback?code=auth-code-123&state={state}&format=json"
            )
            assert cb.status_code == 200
            assert cb.json()["connected"] is True
            assert cb.json()["account_email"] == "alice.founder@gmail.com"
            assert "access_token" not in cb.json()

    # Verify encrypted at rest in MySQL
    db = SessionLocal()
    try:
        rec = db.execute(
            select(ConnectedIntegration).where(
                ConnectedIntegration.user_id == uuid.UUID(u["uid"]),
                ConnectedIntegration.business_id == uuid.UUID(u["biz"]),
                ConnectedIntegration.provider == "gmail",
            )
        ).scalar_one()
        assert rec.encrypted_credentials is not None
        assert "ya29.mock-access" not in rec.encrypted_credentials
        assert json.loads(decrypt_secret(rec.encrypted_credentials))["refresh_token"] == "1//mock-refresh"
    finally:
        db.close()

    st = client.get(
        f"/api/integrations/google/status?business_id={u['biz']}",
        headers={"Authorization": f"Bearer {u['token']}"},
    )
    assert st.status_code == 200 and st.json()["connected"] is True


def test_04_token_refresh_and_gmail_inbox_detail_pagination(gmail_users):
    u = gmail_users["a"]
    ub = gmail_users["b"]

    # Seed an expired token to verify automatic refresh
    db = SessionLocal()
    try:
        db.add(
            ConnectedIntegration(
                user_id=uuid.UUID(u["uid"]),
                business_id=uuid.UUID(u["biz"]),
                provider="gmail",
                account_email="alice.founder@gmail.com",
                status="connected",
                encrypted_credentials=encrypt_secret(
                    json.dumps({"access_token": "old-token", "refresh_token": "1//valid-refresh"})
                ),
                scopes=["https://www.googleapis.com/auth/gmail.readonly"],
                expires_at=datetime.now(timezone.utc) - timedelta(minutes=5),
            )
        )
        db.commit()
    finally:
        db.close()

    mock_list_resp = MagicMock(status_code=200)
    mock_list_resp.json.return_value = {
        "messages": [{"id": "msg-1", "threadId": "thr-1"}],
        "nextPageToken": "page-2-token",
        "resultSizeEstimate": 25,
    }
    mock_meta_resp = MagicMock(status_code=200)
    mock_meta_resp.json.return_value = {
        "id": "msg-1",
        "threadId": "thr-1",
        "snippet": "Please review Q1 pricing",
        "labelIds": ["INBOX", "UNREAD"],
        "payload": {
            "headers": [
                {"name": "From", "value": "Elena Vance <elena@northstar.com>"},
                {"name": "To", "value": "alice.founder@gmail.com"},
                {"name": "Subject", "value": "Q1 Pricing"},
                {"name": "Date", "value": "Tue, 23 Dec 2026 09:00:00 +0000"},
            ]
        },
    }
    mock_detail_resp = MagicMock(status_code=200)
    mock_detail_resp.json.return_value = {
        "id": "msg-1",
        "threadId": "thr-1",
        "snippet": "Please review Q1 pricing",
        "labelIds": ["INBOX", "UNREAD"],
        "payload": {
            "mimeType": "multipart/alternative",
            "headers": [
                {"name": "From", "value": "Elena Vance <elena@northstar.com>"},
                {"name": "To", "value": "alice.founder@gmail.com"},
                {"name": "Subject", "value": "Q1 Pricing"},
                {"name": "Date", "value": "Tue, 23 Dec 2026 09:00:00 +0000"},
            ],
            "parts": [
                {"mimeType": "text/plain", "body": {"data": _b64("Hi Alice, please review Q1 pricing.")}},
                {
                    "mimeType": "text/html",
                    "body": {"data": _b64("<p>Hi Alice</p><script>alert('xss')</script>")},
                },
            ],
        },
    }

    async_client_mock = AsyncMock()
    async_client_mock.get = AsyncMock(side_effect=[mock_list_resp, mock_meta_resp, mock_detail_resp])
    async_client_cm = MagicMock()
    async_client_cm.__aenter__ = AsyncMock(return_value=async_client_mock)
    async_client_cm.__aexit__ = AsyncMock(return_value=None)

    with patch(
        "app.integrations.google_oauth.refresh_google_access_token",
        new=AsyncMock(return_value={"access_token": "ya29.refreshed", "expires_in": 3600}),
    ), patch("app.integrations.gmail_service.httpx.AsyncClient", return_value=async_client_cm):
        lst = client.get(
            f"/api/integrations/gmail/messages?business_id={u['biz']}&unread_only=true",
            headers={"Authorization": f"Bearer {u['token']}"},
        )
        assert lst.status_code == 200
        assert lst.json()["next_page_token"] == "page-2-token"
        assert lst.json()["messages"][0]["unread"] is True
        assert lst.json()["messages"][0]["subject"] == "Q1 Pricing"

        det = client.get(
            f"/api/integrations/gmail/messages/msg-1?business_id={u['biz']}",
            headers={"Authorization": f"Bearer {u['token']}"},
        )
        assert det.status_code == 200
        assert "Hi Alice, please review Q1 pricing." in det.json()["body_text"]
        assert "<script" not in (det.json()["body_html"] or "").lower()

    # Cross-user isolation: User B cannot access User A's Gmail or business
    iso = client.get(
        f"/api/integrations/gmail/messages?business_id={u['biz']}",
        headers={"Authorization": f"Bearer {ub['token']}"},
    )
    assert iso.status_code == 403

    # User B has no Gmail connected in their own business -> 400
    dis = client.get(
        f"/api/integrations/gmail/messages?business_id={ub['biz']}",
        headers={"Authorization": f"Bearer {ub['token']}"},
    )
    assert dis.status_code == 400


def test_05_communication_agent_and_disconnect(gmail_users):
    u = gmail_users["a"]

    db = SessionLocal()
    try:
        db.add(
            ConnectedIntegration(
                user_id=uuid.UUID(u["uid"]),
                business_id=uuid.UUID(u["biz"]),
                provider="gmail",
                account_email="alice.founder@gmail.com",
                status="connected",
                encrypted_credentials=encrypt_secret(
                    json.dumps({"access_token": "ya29.live", "refresh_token": "1//ref"})
                ),
                scopes=["https://www.googleapis.com/auth/gmail.readonly"],
                expires_at=datetime.now(timezone.utc) + timedelta(minutes=30),
            )
        )
        db.commit()
    finally:
        db.close()

    mock_list_resp = MagicMock(status_code=200)
    mock_list_resp.json.return_value = {"messages": [{"id": "m1", "threadId": "t1"}], "resultSizeEstimate": 1}
    mock_meta_resp = MagicMock(status_code=200)
    mock_meta_resp.json.return_value = {
        "id": "m1",
        "threadId": "t1",
        "snippet": "Q1 Pricing",
        "labelIds": ["UNREAD"],
        "payload": {"headers": [{"name": "From", "value": "Elena"}, {"name": "Subject", "value": "Q1 Pricing"}]},
    }
    async_client_mock = AsyncMock()
    async_client_mock.get = AsyncMock(side_effect=[mock_list_resp, mock_meta_resp])
    async_client_cm = MagicMock()
    async_client_cm.__aenter__ = AsyncMock(return_value=async_client_mock)
    async_client_cm.__aexit__ = AsyncMock(return_value=None)

    with patch(
        "app.ai.services.provider_manager.provider_manager.resolve_provider_and_model",
        return_value=(_MockCommProvider(), "gemini-2.5-flash"),
    ), patch("app.integrations.gmail_service.httpx.AsyncClient", return_value=async_client_cm):
        orch = client.post(
            f"/api/orchestrator/run?business_id={u['biz']}",
            headers={"Authorization": f"Bearer {u['token']}"},
            json={"message": "Summarize my unread emails"},
        )
        assert orch.status_code == 200
        data = orch.json()
        assert data["agent_results"][0]["agent_id"] == "communication"
        assert data["agent_results"][0]["data"]["gmail_connected"] is True
        assert data["agent_results"][0]["data"]["message_count"] == 1

    # Disconnect & revoke
    with patch("app.integrations.google_oauth.httpx.AsyncClient") as revoke_cls:
        revoke_inst = MagicMock()
        revoke_inst.post = AsyncMock(return_value=MagicMock(status_code=200))
        revoke_cls.return_value.__aenter__ = AsyncMock(return_value=revoke_inst)
        revoke_cls.return_value.__aexit__ = AsyncMock(return_value=None)

        disc = client.delete(
            f"/api/integrations/google/disconnect?business_id={u['biz']}",
            headers={"Authorization": f"Bearer {u['token']}"},
        )
        assert disc.status_code == 200
        assert disc.json()["connected"] is False
        assert disc.json()["status"] == "disconnected"
