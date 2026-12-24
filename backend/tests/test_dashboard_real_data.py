"""Tests for Phase 8 Step 1: Real Dashboard Data Integration (no fabricated Phase 1 data)."""

import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient
from sqlalchemy import delete

from app.db.session import SessionLocal
from app.integrations.schemas import CalendarEventListResponse
from app.main import app
from app.models.crm_bi import BusinessActivity, Customer, CustomerInteraction
from app.models.governance import ApprovalRequest, ConnectedIntegration
from app.models.user import User
from app.models.workspace import CalendarEvent, Reminder, Task

client = TestClient(app)


def _register_user(email: str, business_name: str) -> tuple[str, str, str]:
    res = client.post(
        "/api/auth/register",
        json={
            "email": email,
            "full_name": "Test Executive",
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


def test_01_new_user_with_no_business_activity():
    email = f"dash-empty-{uuid.uuid4().hex[:8]}@example.com"
    try:
        token, _, biz_id = _register_user(email, "Empty Workspace")
        res = client.get(
            "/api/dashboard/overview",
            headers={"Authorization": f"Bearer {token}", "X-Business-Id": biz_id},
        )
        assert res.status_code == 200, res.text
        body = res.json()

        assert body["tasks"] == []
        assert body["meetings"] == []
        assert body["important_emails"] == []
        assert body["customer_followups"] == []
        assert body["recommendations"] == []
        assert body["business_activity"]["revenue_mtd"] == "$0"
        assert body["business_activity"]["expenses_mtd"] == "$0"
        assert body["business_activity"]["net_margin"] == "—"
        assert body["business_activity"]["highlights"] == []

        pulse = next(m for m in body["metrics"] if m["id"] == "pulse")
        assert pulse["value"] == "—"
        assert pulse["delta"] == "No records"
    finally:
        _cleanup_users([email])


def test_02_user_with_real_tasks():
    email = f"dash-tasks-{uuid.uuid4().hex[:8]}@example.com"
    try:
        token, _, biz_id = _register_user(email, "Task Workspace")
        create_res = client.post(
            "/api/dashboard/tasks",
            headers={"Authorization": f"Bearer {token}", "X-Business-Id": biz_id},
            json={
                "title": "Finalize Q4 tax filings",
                "due_label": "Friday",
                "priority": "high",
                "category": "Finance",
            },
        )
        assert create_res.status_code == 201, create_res.text

        res = client.get(
            "/api/dashboard/overview",
            headers={"Authorization": f"Bearer {token}", "X-Business-Id": biz_id},
        )
        assert res.status_code == 200
        body = res.json()
        assert len(body["tasks"]) == 1
        assert body["tasks"][0]["title"] == "Finalize Q4 tax filings"
        open_metric = next(m for m in body["metrics"] if m["id"] == "open-tasks")
        assert open_metric["value"] == "1"
        assert open_metric["delta"] == "1 high priority"
        assert any("Finalize Q4 tax filings" in r["title"] for r in body["recommendations"])
    finally:
        _cleanup_users([email])


def test_03_connected_calendar_with_zero_events():
    email = f"dash-cal-zero-{uuid.uuid4().hex[:8]}@example.com"
    try:
        token, user_id, biz_id = _register_user(email, "Zero Cal Workspace")
        db = SessionLocal()
        try:
            db.add(
                ConnectedIntegration(
                    user_id=uuid.UUID(user_id),
                    business_id=uuid.UUID(biz_id),
                    provider="google_calendar",
                    account_email=email,
                    status="connected",
                    scopes=["https://www.googleapis.com/auth/calendar.readonly"],
                )
            )
            db.commit()
        finally:
            db.close()

        empty_cal = CalendarEventListResponse(connected=True, account_email=email, events=[])
        with patch(
            "app.services.dashboard_service.list_calendar_events",
            new=AsyncMock(return_value=empty_cal),
        ):
            res = client.get(
                "/api/dashboard/overview",
                headers={"Authorization": f"Bearer {token}", "X-Business-Id": biz_id},
            )
        assert res.status_code == 200
        body = res.json()
        assert body["meetings"] == []
        mtg_metric = next(m for m in body["metrics"] if m["id"] == "meetings")
        assert mtg_metric["value"] == "0"
    finally:
        _cleanup_users([email])


def test_04_user_with_actual_calendar_events():
    email = f"dash-cal-real-{uuid.uuid4().hex[:8]}@example.com"
    try:
        token, user_id, biz_id = _register_user(email, "Real Cal Workspace")
        now = datetime.now(timezone.utc)
        db = SessionLocal()
        try:
            db.add(
                CalendarEvent(
                    user_id=uuid.UUID(user_id),
                    business_id=uuid.UUID(biz_id),
                    title="Board Audit Review",
                    description="Real MySQL calendar event",
                    start_at=now + timedelta(hours=1),
                    end_at=now + timedelta(hours=2),
                    location="Google Meet",
                    participants=["cfo@company.com"],
                    status="confirmed",
                )
            )
            db.commit()
        finally:
            db.close()

        res = client.get(
            "/api/dashboard/overview",
            headers={"Authorization": f"Bearer {token}", "X-Business-Id": biz_id},
        )
        assert res.status_code == 200
        body = res.json()
        assert len(body["meetings"]) == 1
        assert body["meetings"][0]["title"] == "Board Audit Review"
    finally:
        _cleanup_users([email])


def test_05_user_with_no_gmail_connection():
    email = f"dash-nogmail-{uuid.uuid4().hex[:8]}@example.com"
    try:
        token, _, biz_id = _register_user(email, "No Gmail Workspace")
        res = client.get(
            "/api/dashboard/overview",
            headers={"Authorization": f"Bearer {token}", "X-Business-Id": biz_id},
        )
        assert res.status_code == 200
        body = res.json()
        assert body["important_emails"] == []
        email_metric = next(m for m in body["metrics"] if m["id"] == "emails")
        assert email_metric["value"] == "0"
        assert email_metric["delta"] == "Not connected"
    finally:
        _cleanup_users([email])


def test_06_user_with_actual_business_activity_customers_approvals_reminders():
    email = f"dash-bi-{uuid.uuid4().hex[:8]}@example.com"
    try:
        token, user_id, biz_id = _register_user(email, "Active BI Workspace")
        uid = uuid.UUID(user_id)
        bid = uuid.UUID(biz_id)
        db = SessionLocal()
        try:
            db.add(
                BusinessActivity(
                    user_id=uid,
                    business_id=bid,
                    activity_type="revenue",
                    title="Enterprise Retainer Payment",
                    amount=Decimal("20000.00"),
                    currency="USD",
                )
            )
            db.add(
                BusinessActivity(
                    user_id=uid,
                    business_id=bid,
                    activity_type="expense",
                    title="Cloud Infrastructure",
                    amount=Decimal("5000.00"),
                    currency="USD",
                )
            )
            cust = Customer(
                user_id=uid,
                business_id=bid,
                name="Priya Nair",
                email="priya@acme.example",
                company="Acme Logistics",
                stage="Proposal",
                status="active",
            )
            db.add(cust)
            db.flush()
            db.add(
                CustomerInteraction(
                    customer_id=cust.id,
                    user_id=uid,
                    business_id=bid,
                    channel="email",
                    summary="Sent contract draft",
                    next_step="Follow up on redlines",
                )
            )
            db.add(
                ApprovalRequest(
                    user_id=uid,
                    business_id=bid,
                    agent_name="Communication Agent",
                    action_type="send_email",
                    summary="Send contract follow-up to Priya Nair",
                    status="pending",
                )
            )
            db.add(
                Reminder(
                    user_id=uid,
                    business_id=bid,
                    title="Renew SSL certificate",
                    remind_at=datetime.now(timezone.utc) + timedelta(days=1),
                    status="pending",
                )
            )
            db.commit()
        finally:
            db.close()

        res = client.get(
            "/api/dashboard/overview",
            headers={"Authorization": f"Bearer {token}", "X-Business-Id": biz_id},
        )
        assert res.status_code == 200
        body = res.json()
        assert body["business_activity"]["revenue_mtd"] == "$20,000"
        assert body["business_activity"]["expenses_mtd"] == "$5,000"
        assert body["business_activity"]["net_margin"] == "75.0%"
        assert len(body["customer_followups"]) == 1
        assert body["customer_followups"][0]["customer_name"] == "Priya Nair"
        assert any("pending approval" in r["title"].lower() for r in body["recommendations"])
        assert any("Renew SSL certificate" in r["title"] for r in body["recommendations"])
    finally:
        _cleanup_users([email])


def test_07_cross_business_data_isolation():
    email_a = f"dash-iso-a-{uuid.uuid4().hex[:8]}@example.com"
    email_b = f"dash-iso-b-{uuid.uuid4().hex[:8]}@example.com"
    try:
        token_a, _, biz_a = _register_user(email_a, "Business A")
        token_b, _, biz_b = _register_user(email_b, "Business B")

        client.post(
            "/api/dashboard/tasks",
            headers={"Authorization": f"Bearer {token_a}", "X-Business-Id": biz_a},
            json={"title": "Secret Business A Task", "priority": "high"},
        )

        res_b = client.get(
            "/api/dashboard/overview",
            headers={"Authorization": f"Bearer {token_b}", "X-Business-Id": biz_b},
        )
        assert res_b.status_code == 200
        assert res_b.json()["tasks"] == []

        forbidden = client.get(
            "/api/dashboard/overview",
            params={"business_id": biz_a},
            headers={"Authorization": f"Bearer {token_b}"},
        )
        assert forbidden.status_code == 403
    finally:
        _cleanup_users([email_a, email_b])


def test_08_dashboard_loads_when_one_integration_fails():
    email = f"dash-fail-{uuid.uuid4().hex[:8]}@example.com"
    try:
        token, user_id, biz_id = _register_user(email, "Resilient Workspace")
        db = SessionLocal()
        try:
            db.add(
                ConnectedIntegration(
                    user_id=uuid.UUID(user_id),
                    business_id=uuid.UUID(biz_id),
                    provider="gmail",
                    account_email=email,
                    status="connected",
                    scopes=["https://www.googleapis.com/auth/gmail.readonly"],
                )
            )
            db.commit()
        finally:
            db.close()

        with patch(
            "app.services.dashboard_service.list_gmail_messages",
            new=AsyncMock(side_effect=RuntimeError("Gmail upstream timeout")),
        ):
            res = client.get(
                "/api/dashboard/overview",
                headers={"Authorization": f"Bearer {token}", "X-Business-Id": biz_id},
            )
        assert res.status_code == 200
        body = res.json()
        assert body["important_emails"] == []
        assert body["workspace_name"] == "Resilient Workspace"
    finally:
        _cleanup_users([email])
