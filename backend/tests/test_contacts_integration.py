"""Automated tests for Phase 6 Step 7: Google Contacts Integration (Read-Only)."""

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
from app.main import app
from app.models.crm_bi import Customer
from app.models.governance import ConnectedIntegration
from app.models.user import User

client = TestClient(app)


class _MockContactsAIProvider(BaseAIProvider):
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
                "intent": "customer_management",
                "confidence": 0.95,
                "complexity": "simple",
                "requires_planning": False,
                "explanation": "Look up customer and Google Contacts details.",
            })
        else:
            raw = "Found Rahul Sharma (rahul@abctech.com) in Google Contacts matching CRM customer."
        return ProviderGenerationResult(
            raw_text=raw,
            structured=StructuredAIOutput(message=raw),
            provider="gemini",
            model="gemini-2.5-flash",
        )

    async def stream(self, request: AIProviderGenerateRequest):
        yield "ok"


@pytest.fixture()
def contacts_users():
    suffix = uuid.uuid4().hex[:8]
    email_a = f"cnt_a_{suffix}@example.com"
    email_b = f"cnt_b_{suffix}@example.com"

    ra = client.post(
        "/api/auth/register",
        json={
            "email": email_a,
            "full_name": "Alice Contacts",
            "password": "Password123!",
            "business_name": "Alice Contacts Co",
        },
    )
    assert ra.status_code == 201
    rb = client.post(
        "/api/auth/register",
        json={
            "email": email_b,
            "full_name": "Bob Contacts",
            "password": "Password123!",
            "business_name": "Bob Contacts Co",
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
            db.execute(delete(Customer).where(Customer.user_id == uid))
            db.execute(delete(ConnectedIntegration).where(ConnectedIntegration.user_id == uid))
            db.execute(delete(User).where(User.id == uid))
        db.commit()


def _seed_contacts_connection(user_id: str, business_id: str, *, expired: bool = False):
    with SessionLocal() as db:
        rec = ConnectedIntegration(
            user_id=uuid.UUID(user_id),
            business_id=uuid.UUID(business_id),
            provider="google_contacts",
            account_email="alice@gmail.com",
            status="connected",
            encrypted_credentials=encrypt_secret(
                json.dumps({"access_token": "tok_cnt", "refresh_token": "ref_cnt"})
            ),
            scopes=["https://www.googleapis.com/auth/contacts.readonly"],
            expires_at=(
                datetime.now(timezone.utc) - timedelta(minutes=10)
                if expired
                else datetime.now(timezone.utc) + timedelta(hours=1)
            ),
        )
        db.add(rec)
        db.commit()


def test_contacts_oauth_connect_and_callback(contacts_users):
    user_a = contacts_users["a"]
    headers = {"Authorization": f"Bearer {user_a['token']}"}

    with (
        patch("app.core.config.settings.google_client_id", "test-client-id"),
        patch("app.core.config.settings.google_client_secret", "test-client-secret"),
    ):
        res = client.get(
            f"/api/integrations/google/contacts/connect?business_id={user_a['business_id']}",
            headers=headers,
        )
        assert res.status_code == 200
        assert "contacts.readonly" in res.json()["authorization_url"]
        state = res.json()["state"]

        with (
            patch(
                "app.integrations.google_oauth.exchange_code_for_tokens",
                new=AsyncMock(
                    return_value={
                        "access_token": "cnt_tok_123",
                        "refresh_token": "cnt_ref_123",
                        "expires_in": 3600,
                    }
                ),
            ),
            patch(
                "app.integrations.google_oauth.fetch_contacts_profile_email",
                new=AsyncMock(return_value="alice@gmail.com"),
            ),
        ):
            cb = client.get(
                f"/api/integrations/google/callback?code=code_cnt&state={state}",
                follow_redirects=False,
            )
        assert cb.status_code in (302, 307)
        assert "contacts=connected" in cb.headers["location"]

    with SessionLocal() as db:
        rec = db.scalar(
            select(ConnectedIntegration).where(
                ConnectedIntegration.user_id == uuid.UUID(user_a["user_id"]),
                ConnectedIntegration.provider == "google_contacts",
            )
        )
        assert rec is not None
        assert "cnt_tok_123" not in rec.encrypted_credentials
        dec = json.loads(decrypt_secret(rec.encrypted_credentials))
        assert dec["access_token"] == "cnt_tok_123"


def test_contacts_list_search_detail_crm_matching_duplicates_and_isolation(contacts_users):
    user_a = contacts_users["a"]
    user_b = contacts_users["b"]
    headers_a = {"Authorization": f"Bearer {user_a['token']}"}
    headers_b = {"Authorization": f"Bearer {user_b['token']}"}

    # Seed CRM customer & expired Google Contacts connection
    with SessionLocal() as db:
        db.add(
            Customer(
                user_id=uuid.UUID(user_a["user_id"]),
                business_id=uuid.UUID(user_a["business_id"]),
                name="Rahul Sharma",
                email="rahul@abctech.com",
                company="ABC Technologies",
                stage="Qualified",
                status="active",
            )
        )
        db.commit()
    _seed_contacts_connection(user_a["user_id"], user_a["business_id"], expired=True)

    list_resp = MagicMock(status_code=200)
    list_resp.json.return_value = {
        "nextPageToken": "cnt_page_2",
        "totalPeople": 3,
        "connections": [
            {
                "resourceName": "people/c1",
                "names": [{"displayName": "Rahul Sharma"}],
                "emailAddresses": [{"value": "rahul@abctech.com"}],
                "phoneNumbers": [{"value": "+91-9876543210"}],
                "organizations": [{"name": "ABC Technologies", "title": "Project Manager"}],
            },
            {
                "resourceName": "people/c2",
                "names": [{"displayName": "Rahul S."}],
                "emailAddresses": [{"value": "rahul@abctech.com"}],
            },
            {
                "resourceName": "people/c3",
                # Missing name & email to test incomplete contact handling
                "phoneNumbers": [{"value": "+1-555-0100"}],
            },
        ],
    }

    search_resp = MagicMock(status_code=200)
    search_resp.json.return_value = {
        "results": [
            {
                "person": {
                    "resourceName": "people/c1",
                    "names": [{"displayName": "Rahul Sharma"}],
                    "emailAddresses": [{"value": "rahul@abctech.com"}],
                    "organizations": [{"name": "ABC Technologies", "title": "Project Manager"}],
                }
            }
        ]
    }

    detail_resp = MagicMock(status_code=200)
    detail_resp.json.return_value = {
        "resourceName": "people/c1",
        "names": [{"displayName": "Rahul Sharma"}],
        "emailAddresses": [{"value": "rahul@abctech.com"}],
        "phoneNumbers": [{"value": "+91-9876543210"}],
        "organizations": [{"name": "ABC Technologies", "title": "Project Manager"}],
        "biographies": [{"value": "Primary technical contact."}],
        "addresses": [{"formattedValue": "Bengaluru, India"}],
    }

    mock_client = AsyncMock()
    mock_client.get = AsyncMock(side_effect=[list_resp, search_resp, detail_resp])
    mock_client.__aenter__ = AsyncMock(return_value=mock_client)
    mock_client.__aexit__ = AsyncMock(return_value=False)

    with (
        patch(
            "app.integrations.google_oauth.refresh_google_access_token",
            new=AsyncMock(return_value={"access_token": "refreshed_cnt_tok", "expires_in": 3600}),
        ),
        patch("app.integrations.google_contacts_service.httpx.AsyncClient", return_value=mock_client),
    ):
        r_list = client.get(
            f"/api/integrations/google/contacts?business_id={user_a['business_id']}",
            headers=headers_a,
        )
        assert r_list.status_code == 200
        d = r_list.json()
        assert len(d["contacts"]) == 3
        assert d["next_page_token"] == "cnt_page_2"
        assert d["duplicate_count"] == 1
        assert d["contacts"][0]["crm_matches"][0]["customer_name"] == "Rahul Sharma"
        assert d["contacts"][1]["is_duplicate"] is True
        assert d["contacts"][2]["display_name"] == "+1-555-0100"

        r_search = client.get(
            f"/api/integrations/google/contacts/search?q=Rahul&business_id={user_a['business_id']}",
            headers=headers_a,
        )
        assert r_search.status_code == 200
        assert r_search.json()["contacts"][0]["organization"] == "ABC Technologies"

        r_det = client.get(
            f"/api/integrations/google/contacts/people/c1?business_id={user_a['business_id']}",
            headers=headers_a,
        )
        assert r_det.status_code == 200
        assert r_det.json()["biography"] == "Primary technical contact."

    # Invalid resource name rejected (400)
    r_bad = client.get(
        f"/api/integrations/google/contacts/people/bad!name?business_id={user_a['business_id']}",
        headers=headers_a,
    )
    assert r_bad.status_code == 400

    # Cross-user isolation (403)
    r_iso = client.get(
        f"/api/integrations/google/contacts?business_id={user_a['business_id']}",
        headers=headers_b,
    )
    assert r_iso.status_code == 403

    # Google API 429 error handling
    rl_resp = MagicMock(status_code=429)
    mock_client.get = AsyncMock(return_value=rl_resp)
    with patch("app.integrations.google_contacts_service.httpx.AsyncClient", return_value=mock_client):
        r_rl = client.get(
            f"/api/integrations/google/contacts?business_id={user_a['business_id']}",
            headers=headers_a,
        )
    assert r_rl.status_code == 429

    # Disconnect
    with patch("app.integrations.google_oauth.httpx.AsyncClient") as revoke_cls:
        revoke_inst = MagicMock()
        revoke_inst.post = AsyncMock(return_value=MagicMock(status_code=200))
        revoke_cls.return_value.__aenter__ = AsyncMock(return_value=revoke_inst)
        revoke_cls.return_value.__aexit__ = AsyncMock(return_value=None)
        r_disc = client.delete(
            f"/api/integrations/google/contacts/disconnect?business_id={user_a['business_id']}",
            headers=headers_a,
        )
    assert r_disc.status_code == 200
    assert r_disc.json()["connected"] is False


def test_crm_agent_with_google_contacts(contacts_users):
    user_a = contacts_users["a"]
    headers = {"Authorization": f"Bearer {user_a['token']}"}
    _seed_contacts_connection(user_a["user_id"], user_a["business_id"])

    list_resp = MagicMock(status_code=200)
    list_resp.json.return_value = {
        "connections": [
            {
                "resourceName": "people/c1",
                "names": [{"displayName": "Rahul Sharma"}],
                "emailAddresses": [{"value": "rahul@abctech.com"}],
                "organizations": [{"name": "ABC Technologies"}],
            }
        ]
    }
    mock_client = AsyncMock()
    mock_client.get = AsyncMock(return_value=list_resp)
    mock_client.__aenter__ = AsyncMock(return_value=mock_client)
    mock_client.__aexit__ = AsyncMock(return_value=False)

    with (
        patch("app.integrations.google_contacts_service.httpx.AsyncClient", return_value=mock_client),
        patch(
            "app.ai.services.provider_manager.provider_manager.resolve_provider_and_model",
            return_value=(_MockContactsAIProvider(), "gemini-2.5-flash"),
        ),
    ):
        res = client.post(
            f"/api/orchestrator/run?business_id={user_a['business_id']}",
            headers=headers,
            json={"message": "Find Rahul's contact details for ABC Technologies"},
        )
    assert res.status_code == 200
    body = res.json()
    assert body["agent_results"][0]["agent_id"] == "crm"
    assert body["agent_results"][0]["data"]["google_contacts_connected"] is True
    assert body["agent_results"][0]["data"]["google_contacts_count"] == 1
