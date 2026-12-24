"""Tests for Phase 8 Step 4: Real Business Intelligence and Financial Management."""

import uuid
from datetime import datetime, timedelta, timezone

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
            "full_name": "BI Executive",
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


def test_bi_crud_aggregation_and_insufficient_history():
    email = f"bi-crud-{uuid.uuid4().hex[:8]}@example.com"
    try:
        token, _, biz_id = _register_user(email, "BI Finance Biz")
        headers = {"Authorization": f"Bearer {token}"}
        params = {"business_id": biz_id}

        # Empty summary first
        empty_sum = client.get("/api/bi/summary", headers=headers, params=params)
        assert empty_sum.status_code == 200
        assert empty_sum.json()["has_data"] is False
        assert empty_sum.json()["total_revenue"] == 0.0

        now = datetime.now(timezone.utc)
        r1 = client.post(
            "/api/bi/activities",
            headers=headers,
            params=params,
            json={
                "activity_type": "revenue",
                "title": "Enterprise Annual Subscription",
                "amount": 15000.50,
                "currency": "USD",
                "category": "SaaS",
                "notes": "Annual prepay",
                "recorded_at": now.isoformat(),
            },
        )
        r2 = client.post(
            "/api/bi/activities",
            headers=headers,
            params=params,
            json={
                "activity_type": "expense",
                "title": "AWS Cloud Hosting",
                "amount": 2500.25,
                "currency": "USD",
                "category": "Infrastructure",
                "recorded_at": now.isoformat(),
            },
        )
        assert r1.status_code == 201, r1.text
        assert r2.status_code == 201, r2.text

        sum_res = client.get("/api/bi/summary", headers=headers, params=params)
        assert sum_res.status_code == 200
        summary = sum_res.json()
        assert summary["has_data"] is True
        assert summary["total_revenue"] == 15000.50
        assert summary["total_expenses"] == 2500.25
        assert summary["net_balance"] == 12500.25
        assert summary["has_prior_month_data"] is False
        assert "at least two months" in (summary["insufficient_data_note"] or "").lower()

        # Edit expense
        upd = client.put(
            f"/api/bi/activities/{r2.json()['id']}",
            headers=headers,
            params=params,
            json={"amount": 3000.00, "category": "Cloud"},
        )
        assert upd.status_code == 200
        assert upd.json()["amount"] == 3000.0
        assert upd.json()["category"] == "Cloud"

        # Analyze BI question
        ana = client.post(
            "/api/bi/analyze",
            headers=headers,
            params=params,
            json={"question": "What is my total revenue this month?"},
        )
        assert ana.status_code == 200
        assert ana.json()["is_ai_generated"] is True
        assert ana.json()["calculated_facts"]["total_revenue"] == 15000.50

        # Delete
        del_res = client.delete(
            f"/api/bi/activities/{r2.json()['id']}",
            headers=headers,
            params=params,
        )
        assert del_res.status_code == 204
    finally:
        _cleanup_users([email])


def test_bi_validation_filtering_sorting_and_isolation():
    email_a = f"bi-iso-a-{uuid.uuid4().hex[:8]}@example.com"
    email_b = f"bi-iso-b-{uuid.uuid4().hex[:8]}@example.com"
    try:
        token_a, _, biz_a = _register_user(email_a, "BI Biz A")
        token_b, _, biz_b = _register_user(email_b, "BI Biz B")
        headers_a = {"Authorization": f"Bearer {token_a}"}

        # Validation: negative/zero amount and invalid currency rejected
        assert (
            client.post(
                "/api/bi/activities",
                headers=headers_a,
                params={"business_id": biz_a},
                json={
                    "activity_type": "revenue",
                    "title": "Invalid zero amount",
                    "amount": 0,
                    "currency": "USD",
                },
            ).status_code
            == 422
        )
        assert (
            client.post(
                "/api/bi/activities",
                headers=headers_a,
                params={"business_id": biz_a},
                json={
                    "activity_type": "revenue",
                    "title": "Invalid currency",
                    "amount": 100,
                    "currency": "US1",
                },
            ).status_code
            == 422
        )

        # Create two activities in different months
        last_month = datetime.now(timezone.utc) - timedelta(days=35)
        this_month = datetime.now(timezone.utc)
        client.post(
            "/api/bi/activities",
            headers=headers_a,
            params={"business_id": biz_a},
            json={
                "activity_type": "revenue",
                "title": "Last Month Deal",
                "amount": 5000,
                "currency": "USD",
                "category": "Sales",
                "recorded_at": last_month.isoformat(),
            },
        )
        client.post(
            "/api/bi/activities",
            headers=headers_a,
            params={"business_id": biz_a},
            json={
                "activity_type": "expense",
                "title": "Software License",
                "amount": 1200,
                "currency": "USD",
                "category": "Software",
                "recorded_at": this_month.isoformat(),
            },
        )

        # Filter by type & sort by amount
        sorted_amt = client.get(
            "/api/bi/activities",
            headers=headers_a,
            params={"business_id": biz_a, "sort_by": "amount_desc"},
        ).json()
        assert [a["amount"] for a in sorted_amt] == [5000.0, 1200.0]

        filtered_cat = client.get(
            "/api/bi/activities",
            headers=headers_a,
            params={"business_id": biz_a, "category": "Software"},
        ).json()
        assert len(filtered_cat) == 1
        assert filtered_cat[0]["title"] == "Software License"

        # Business isolation
        assert (
            client.get(
                "/api/bi/summary",
                headers={"Authorization": f"Bearer {token_b}"},
                params={"business_id": biz_b},
            ).json()["activity_count"]
            == 0
        )
        assert (
            client.get(
                "/api/bi/activities",
                headers={"Authorization": f"Bearer {token_b}"},
                params={"business_id": biz_a},
            ).status_code
            == 403
        )
    finally:
        _cleanup_users([email_a, email_b])


def test_bi_does_not_combine_different_currencies():
    email = f"bi-curr-{uuid.uuid4().hex[:8]}@example.com"
    try:
        token, _, biz_id = _register_user(email, "Multi-Currency Biz")
        headers = {"Authorization": f"Bearer {token}"}
        params = {"business_id": biz_id}
        now = datetime.now(timezone.utc)

        client.post(
            "/api/bi/activities",
            headers=headers,
            params=params,
            json={
                "activity_type": "revenue",
                "title": "India Client Invoice",
                "amount": 100000,
                "currency": "INR",
                "recorded_at": (now - timedelta(hours=2)).isoformat(),
            },
        )
        client.post(
            "/api/bi/activities",
            headers=headers,
            params=params,
            json={
                "activity_type": "revenue",
                "title": "US Client Invoice",
                "amount": 2000,
                "currency": "USD",
                "recorded_at": now.isoformat(),
            },
        )

        sum_res = client.get("/api/bi/summary", headers=headers, params=params)
        assert sum_res.status_code == 200
        body = sum_res.json()
        assert body["currency"] == "USD"
        assert body["total_revenue"] == 2000.0
        assert "Multiple currencies recorded" in (body["insufficient_data_note"] or "")
    finally:
        _cleanup_users([email])
