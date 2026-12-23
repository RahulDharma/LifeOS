"""Automated tests for Phase 6 Step 5: Gmail Sending & Reply Automation."""

import base64
import json
import uuid
from datetime import datetime, timedelta, timezone
from email import message_from_bytes
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete, select

from app.ai.providers.base import BaseAIProvider
from app.ai.schemas.ai_request import AIProviderGenerateRequest
from app.ai.schemas.ai_response import AIModelInfo, ProviderGenerationResult, StructuredAIOutput
from app.core.security import encrypt_secret
from app.db.session import SessionLocal
from app.integrations.gmail_service import build_mime_raw
from app.main import app
from app.models.governance import AgentExecutionLog, ApprovalRequest, ConnectedIntegration
from app.models.user import User

client = TestClient(app)


class _MockSendAIProvider(BaseAIProvider):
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
            "subject": "Re: Q1 Pricing Proposal",
            "body": "Hi Elena,\n\nThanks for sending the Q1 pricing details. We will review and confirm tomorrow.\n\nBest,\nAlice",
            "thread_summary": "Elena asked for Q1 pricing confirmation.",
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
def gmail_send_users():
    suffix = uuid.uuid4().hex[:8]
    email_a = f"gsend_a_{suffix}@example.com"
    email_b = f"gsend_b_{suffix}@example.com"

    ra = client.post(
        "/api/auth/register",
        json={
            "email": email_a,
            "full_name": "Alice Send",
            "password": "Password123!",
            "business_name": "Alice Send Co",
        },
    )
    assert ra.status_code == 201
    rb = client.post(
        "/api/auth/register",
        json={
            "email": email_b,
            "full_name": "Bob Send",
            "password": "Password123!",
            "business_name": "Bob Send Co",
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


def _seed_gmail(user_id: str, business_id: str, *, include_send: bool = True, expired: bool = False):
    scopes = ["https://www.googleapis.com/auth/gmail.readonly"]
    if include_send:
        scopes.append("https://www.googleapis.com/auth/gmail.send")
    with SessionLocal() as db:
        rec = ConnectedIntegration(
            user_id=uuid.UUID(user_id),
            business_id=uuid.UUID(business_id),
            provider="gmail",
            account_email="alice@gmail.com",
            status="connected",
            encrypted_credentials=encrypt_secret(
                json.dumps({"access_token": "tok_gmail", "refresh_token": "ref_gmail"})
            ),
            scopes=scopes,
            expires_at=(
                datetime.now(timezone.utc) - timedelta(minutes=10)
                if expired
                else datetime.now(timezone.utc) + timedelta(hours=1)
            ),
        )
        db.add(rec)
        db.commit()


def test_mime_construction_and_incremental_oauth(gmail_send_users):
    user_a = gmail_send_users["a"]
    headers = {"Authorization": f"Bearer {user_a['token']}"}

    raw_b64 = build_mime_raw(
        to=["client@example.com"],
        cc=["partner@example.com"],
        bcc=["audit@example.com"],
        subject="Re: Contract",
        body="Approved.",
        in_reply_to="<msg1@mail.gmail.com>",
        references="<msg1@mail.gmail.com>",
    )
    parsed = message_from_bytes(base64.urlsafe_b64decode(raw_b64.encode("ascii")))
    assert parsed["To"] == "client@example.com"
    assert parsed["Cc"] == "partner@example.com"
    assert parsed["Bcc"] == "audit@example.com"
    assert parsed["Subject"] == "Re: Contract"
    assert parsed["In-Reply-To"] == "<msg1@mail.gmail.com>"

    with (
        patch("app.core.config.settings.google_client_id", "test-client-id"),
        patch("app.core.config.settings.google_client_secret", "test-client-secret"),
    ):
        res = client.get(
            f"/api/integrations/google/connect?include_send=true&business_id={user_a['business_id']}",
            headers=headers,
        )
    assert res.status_code == 200
    assert "gmail.send" in res.json()["authorization_url"]
    assert "gmail.readonly" in res.json()["authorization_url"]


def test_reply_all_draft_and_approval_guards(gmail_send_users):
    user_a = gmail_send_users["a"]
    user_b = gmail_send_users["b"]
    headers_a = {"Authorization": f"Bearer {user_a['token']}"}
    headers_b = {"Authorization": f"Bearer {user_b['token']}"}

    # Seed Gmail WITHOUT send scope first to test missing permission guard
    _seed_gmail(user_a["user_id"], user_a["business_id"], include_send=False)

    orig_msg_resp = MagicMock(status_code=200)
    orig_msg_resp.json.return_value = {
        "id": "orig_1",
        "threadId": "thr_99",
        "snippet": "Please confirm Q1 pricing.",
        "labelIds": ["INBOX"],
        "payload": {
            "mimeType": "text/plain",
            "headers": [
                {"name": "From", "value": "Elena Vance <elena@northstar.com>"},
                {"name": "To", "value": "alice@gmail.com"},
                {"name": "Cc", "value": "cfo@northstar.com"},
                {"name": "Subject", "value": "Q1 Pricing Proposal"},
                {"name": "Message-ID", "value": "<orig1@northstar.com>"},
            ],
            "body": {
                "data": base64.urlsafe_b64encode(b"Please confirm Q1 pricing.").decode("ascii")
            },
        },
    }

    mock_client = AsyncMock()
    mock_client.get = AsyncMock(return_value=orig_msg_resp)
    mock_client.__aenter__ = AsyncMock(return_value=mock_client)
    mock_client.__aexit__ = AsyncMock(return_value=False)

    with (
        patch("app.integrations.gmail_service.httpx.AsyncClient", return_value=mock_client),
        patch(
            "app.ai.services.provider_manager.provider_manager.resolve_provider_and_model",
            return_value=(_MockSendAIProvider(), "gemini-2.5-flash"),
        ),
    ):
        draft_res = client.post(
            f"/api/integrations/gmail/draft?business_id={user_a['business_id']}",
            headers=headers_a,
            json={
                "mode": "reply_all",
                "tone": "professional",
                "reply_to_message_id": "orig_1",
                "instruction": "Confirm we will review tomorrow.",
            },
        )
    assert draft_res.status_code == 200
    draft = draft_res.json()
    assert draft["to"] == ["elena@northstar.com"]
    assert "cfo@northstar.com" in draft["cc"]
    assert draft["thread_id"] == "thr_99"
    assert draft["in_reply_to"] == "<orig1@northstar.com>"

    # Request approval (never sends automatically)
    req_res = client.post(
        f"/api/integrations/gmail/send/request?business_id={user_a['business_id']}",
        headers=headers_a,
        json={
            "to": draft["to"],
            "cc": draft["cc"],
            "subject": draft["subject"],
            "body": draft["body"],
            "thread_id": draft["thread_id"],
            "in_reply_to": draft["in_reply_to"],
            "references": draft["references"],
        },
    )
    assert req_res.status_code == 200
    approval_1 = req_res.json()
    assert approval_1["status"] == "pending"

    # Cross-user isolation: User B cannot approve User A's email
    iso_res = client.post(
        f"/api/integrations/gmail/send/approvals/{approval_1['approval_id']}/approve?business_id={user_a['business_id']}",
        headers=headers_b,
        json={},
    )
    assert iso_res.status_code == 403

    # Modified draft requires new approval (409)
    mod_res = client.post(
        f"/api/integrations/gmail/send/approvals/{approval_1['approval_id']}/approve?business_id={user_a['business_id']}",
        headers=headers_a,
        json={"body": "Tampered body text"},
    )
    assert mod_res.status_code == 409

    # Missing gmail.send scope blocks sending (403)
    no_scope_res = client.post(
        f"/api/integrations/gmail/send/approvals/{approval_1['approval_id']}/approve?business_id={user_a['business_id']}",
        headers=headers_a,
        json={"draft_hash": approval_1["draft_hash"]},
    )
    assert no_scope_res.status_code == 403

    # Rejection prevents sending
    req2 = client.post(
        f"/api/integrations/gmail/send/request?business_id={user_a['business_id']}",
        headers=headers_a,
        json={"to": ["elena@northstar.com"], "subject": "Test", "body": "Hello"},
    ).json()
    rej = client.post(
        f"/api/integrations/gmail/send/approvals/{req2['approval_id']}/reject?business_id={user_a['business_id']}",
        headers=headers_a,
    )
    assert rej.status_code == 200
    assert rej.json()["status"] == "rejected"


def test_approve_and_send_with_refresh_and_duplicate_guard(gmail_send_users):
    user_a = gmail_send_users["a"]
    headers_a = {"Authorization": f"Bearer {user_a['token']}"}

    # Seed expired Gmail WITH send scope to test token refresh + send
    _seed_gmail(user_a["user_id"], user_a["business_id"], include_send=True, expired=True)

    req = client.post(
        f"/api/integrations/gmail/send/request?business_id={user_a['business_id']}",
        headers=headers_a,
        json={
            "to": ["elena@northstar.com"],
            "subject": "Confirmed",
            "body": "Looking forward to working together.",
        },
    ).json()

    send_resp = MagicMock(status_code=200)
    send_resp.json.return_value = {"id": "sent_msg_777", "threadId": "thr_777"}
    mock_client = AsyncMock()
    mock_client.post = AsyncMock(return_value=send_resp)
    mock_client.__aenter__ = AsyncMock(return_value=mock_client)
    mock_client.__aexit__ = AsyncMock(return_value=False)

    with (
        patch(
            "app.integrations.google_oauth.refresh_google_access_token",
            new=AsyncMock(return_value={"access_token": "refreshed_send_tok", "expires_in": 3600}),
        ),
        patch("app.integrations.gmail_service.httpx.AsyncClient", return_value=mock_client),
    ):
        app_res = client.post(
            f"/api/integrations/gmail/send/approvals/{req['approval_id']}/approve?business_id={user_a['business_id']}",
            headers=headers_a,
            json={"draft_hash": req["draft_hash"]},
        )
    assert app_res.status_code == 200
    assert app_res.json()["status"] == "executed"
    assert app_res.json()["gmail_message_id"] == "sent_msg_777"

    # Duplicate send attempt is rejected with 409
    dup_res = client.post(
        f"/api/integrations/gmail/send/approvals/{req['approval_id']}/approve?business_id={user_a['business_id']}",
        headers=headers_a,
        json={"draft_hash": req["draft_hash"]},
    )
    assert dup_res.status_code == 409

    # Verify audit log recorded
    with SessionLocal() as db:
        log = db.scalar(
            select(AgentExecutionLog).where(
                AgentExecutionLog.user_id == uuid.UUID(user_a["user_id"]),
                AgentExecutionLog.intent == "email_send",
            )
        )
        assert log is not None
        assert log.status == "completed"
