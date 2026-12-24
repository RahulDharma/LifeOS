"""Tests for Phase 8 Step 3: Complete CRM Customer Management."""

import uuid

from fastapi.testclient import TestClient
from sqlalchemy import delete

from app.db.session import SessionLocal
from app.main import app
from app.models.user import User

client = TestClient(app)


def _register_user(email: str, business_name: str) -> tuple[str, str, str]:
    res = client.post(
        "/api/auth/register",
        json={
            "email": email,
            "full_name": "CRM Owner",
            "password": "StrongPassword123!",
            "business_name": business_name,
        },
    )
    assert res.status_code == 201, res.text
    data = res.json()
    return data["access_token"], data["user"]["id"], data["businesses"][0]["id"]


def _cleanup_users(emails: list[str]) -> None:
    db = SessionLocal()
    try:
        db.execute(delete(User).where(User.email.in_(emails)))
        db.commit()
    finally:
        db.close()


def test_customer_crud_interactions_and_persistence():
    email = f"crm-crud-{uuid.uuid4().hex[:8]}@example.com"
    try:
        token, _, biz_id = _register_user(email, "CRM Biz")
        headers = {"Authorization": f"Bearer {token}"}
        params = {"business_id": biz_id}

        # Create customer
        c_res = client.post(
            "/api/customers",
            headers=headers,
            params=params,
            json={
                "name": "Aarav Mehta",
                "email": "aarav@mehtalogistics.example",
                "phone": "+91-9876543210",
                "company": "Mehta Logistics",
                "stage": "Qualified Lead",
                "status": "active",
                "notes": "Interested in annual plan",
            },
        )
        assert c_res.status_code == 201, c_res.text
        customer = c_res.json()
        assert customer["name"] == "Aarav Mehta"
        assert customer["needs_followup"] is True

        # Insights before interactions (notes exist -> available)
        ins_res = client.post(
            f"/api/customers/{customer['id']}/insights",
            headers=headers,
            params=params,
        )
        assert ins_res.status_code == 200
        assert ins_res.json()["is_ai_generated"] is True

        # Log interaction
        int_res = client.post(
            f"/api/customers/{customer['id']}/interactions",
            headers=headers,
            params=params,
            json={
                "channel": "call",
                "summary": "Discussed 25-seat rollout timeline",
                "next_step": "Send revised commercial proposal",
            },
        )
        assert int_res.status_code == 201, int_res.text

        # Retrieve detail and verify persistence
        det_res = client.get(
            f"/api/customers/{customer['id']}",
            headers=headers,
            params=params,
        )
        assert det_res.status_code == 200
        detail = det_res.json()
        assert detail["interaction_count"] == 1
        assert detail["next_step"] == "Send revised commercial proposal"
        assert len(detail["interactions"]) == 1
        assert detail["interactions"][0]["channel"] == "call"

        # Update customer
        upd_res = client.put(
            f"/api/customers/{customer['id']}",
            headers=headers,
            params=params,
            json={"stage": "Proposal", "status": "inactive"},
        )
        assert upd_res.status_code == 200
        assert upd_res.json()["stage"] == "Proposal"
        assert upd_res.json()["status"] == "inactive"

        # Delete customer
        del_res = client.delete(
            f"/api/customers/{customer['id']}",
            headers=headers,
            params=params,
        )
        assert del_res.status_code == 204
        assert (
            client.get(
                f"/api/customers/{customer['id']}",
                headers=headers,
                params=params,
            ).status_code
            == 404
        )
    finally:
        _cleanup_users([email])


def test_customer_search_filter_sort_duplicates_and_validation():
    email = f"crm-filter-{uuid.uuid4().hex[:8]}@example.com"
    try:
        token, _, biz_id = _register_user(email, "CRM Filter Biz")
        headers = {"Authorization": f"Bearer {token}"}
        params = {"business_id": biz_id}

        r1 = client.post(
            "/api/customers",
            headers=headers,
            params=params,
            json={
                "name": "Zara Khan",
                "email": "zara@alpha.example",
                "company": "Alpha Corp",
                "status": "active",
            },
        )
        r2 = client.post(
            "/api/customers",
            headers=headers,
            params=params,
            json={
                "name": "Ananya Rao",
                "email": "ananya@beta.example",
                "company": "Beta Systems",
                "status": "archived",
            },
        )
        assert r1.status_code == 201 and r2.status_code == 201

        # Duplicate email rejected with 409
        dup_res = client.post(
            "/api/customers",
            headers=headers,
            params=params,
            json={"name": "Duplicate Zara", "email": "ZARA@alpha.example"},
        )
        assert dup_res.status_code == 409

        # Invalid input rejected with 422
        bad_res = client.post(
            "/api/customers",
            headers=headers,
            params=params,
            json={"name": "A", "email": "not-an-email"},
        )
        assert bad_res.status_code == 422

        # Filter by status
        active_list = client.get(
            "/api/customers",
            headers=headers,
            params={"business_id": biz_id, "status": "active"},
        ).json()
        assert [c["name"] for c in active_list] == ["Zara Khan"]

        # Search
        beta_list = client.get(
            "/api/customers",
            headers=headers,
            params={"business_id": biz_id, "q": "Beta"},
        ).json()
        assert [c["name"] for c in beta_list] == ["Ananya Rao"]

        # Sort by name
        sorted_names = client.get(
            "/api/customers",
            headers=headers,
            params={"business_id": biz_id, "sort_by": "name"},
        ).json()
        assert [c["name"] for c in sorted_names] == ["Ananya Rao", "Zara Khan"]
    finally:
        _cleanup_users([email])


def test_customer_business_isolation():
    email_a = f"crm-iso-a-{uuid.uuid4().hex[:8]}@example.com"
    email_b = f"crm-iso-b-{uuid.uuid4().hex[:8]}@example.com"
    try:
        token_a, _, biz_a = _register_user(email_a, "CRM Biz A")
        token_b, _, biz_b = _register_user(email_b, "CRM Biz B")

        cust_a = client.post(
            "/api/customers",
            headers={"Authorization": f"Bearer {token_a}"},
            params={"business_id": biz_a},
            json={"name": "Private Client A", "email": "client@biza.example"},
        ).json()

        # User B sees empty list in Biz B
        list_b = client.get(
            "/api/customers",
            headers={"Authorization": f"Bearer {token_b}"},
            params={"business_id": biz_b},
        )
        assert list_b.status_code == 200
        assert list_b.json() == []

        # User B cannot read or modify Biz A
        assert (
            client.get(
                f"/api/customers/{cust_a['id']}",
                headers={"Authorization": f"Bearer {token_b}"},
                params={"business_id": biz_a},
            ).status_code
            == 403
        )
        assert (
            client.delete(
                f"/api/customers/{cust_a['id']}",
                headers={"Authorization": f"Bearer {token_b}"},
                params={"business_id": biz_b},
            ).status_code
            == 404
        )
    finally:
        _cleanup_users([email_a, email_b])
