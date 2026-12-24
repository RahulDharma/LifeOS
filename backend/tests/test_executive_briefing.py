"""Tests for LifeOS Daily Executive Briefing & Voice Preferences."""

import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient
from sqlalchemy import delete

from app.db.session import SessionLocal
from app.integrations.schemas import GmailMessageListResponse, GmailMessageSummary
from app.main import app
from app.models.crm_bi import BusinessActivity, Customer, CustomerInteraction
from app.models.governance import ConnectedIntegration
from app.models.user import User
from app.models.workspace import CalendarEvent, Reminder, Task

client = TestClient(app)


def _register_user(email: str, business_name: str) -> tuple[str, str, str]:
    res = client.post(
        "/api/auth/register",
        json={
            "email": email,
            "full_name": "Rahul Sharma",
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


def test_briefing_empty_dashboard_and_disconnected_integrations():
    email = f"brief-empty-{uuid.uuid4().hex[:8]}@example.com"
    try:
        token, _, biz_id = _register_user(email, "Fresh Biz")
        res = client.get(
            "/api/dashboard/briefing",
            headers={"Authorization": f"Bearer {token}"},
            params={"business_id": biz_id, "length": "detailed"},
        )
        assert res.status_code == 200, res.text
        body = res.json()
        assert body["counts"]["pending_tasks"] == 0
        assert body["counts"]["overdue_tasks"] == 0
        assert body["counts"]["unread_emails"] == 0
        assert body["integrations"]["gmail_connected"] is False
        assert body["integrations"]["calendar_connected"] is False
        assert "not connected" in body["spoken_script"].lower()
        assert body["priorities"] == []
    finally:
        _cleanup_users([email])


def test_briefing_aggregation_priority_ordering_and_real_data():
    email = f"brief-real-{uuid.uuid4().hex[:8]}@example.com"
    try:
        token, user_id, biz_id = _register_user(email, "Active Exec Biz")
        uid = uuid.UUID(user_id)
        bid = uuid.UUID(biz_id)
        now = datetime.now(timezone.utc)

        db = SessionLocal()
        try:
            db.add(
                Task(
                    user_id=uid,
                    business_id=bid,
                    title="Submit GST reconciliation",
                    priority="critical",
                    due_at=now - timedelta(hours=2),
                    due_label="2h ago",
                    completed=False,
                )
            )
            db.add(
                Task(
                    user_id=uid,
                    business_id=bid,
                    title="Review hiring plan",
                    priority="high",
                    due_at=now + timedelta(hours=4),
                    due_label="Today",
                    completed=False,
                )
            )
            db.add(
                CalendarEvent(
                    user_id=uid,
                    business_id=bid,
                    title="Executive Standup",
                    start_at=now + timedelta(hours=1),
                    end_at=now + timedelta(hours=2),
                    location="Google Meet",
                    status="confirmed",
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
                    summary="Sent contract",
                    next_step="Confirm signature date",
                )
            )
            db.add(
                Reminder(
                    user_id=uid,
                    business_id=bid,
                    title="Approve payroll",
                    remind_at=now - timedelta(minutes=10),
                    status="pending",
                )
            )
            db.add(
                BusinessActivity(
                    user_id=uid,
                    business_id=bid,
                    activity_type="revenue",
                    title="Annual Retainer",
                    amount=Decimal("12000.00"),
                    currency="USD",
                )
            )
            db.add(
                ConnectedIntegration(
                    user_id=uid,
                    business_id=bid,
                    provider="gmail",
                    account_email=email,
                    status="connected",
                    scopes=["https://www.googleapis.com/auth/gmail.readonly"],
                )
            )
            db.commit()
        finally:
            db.close()

        mock_gmail = GmailMessageListResponse(
            connected=True,
            account_email=email,
            messages=[
                GmailMessageSummary(
                    id="m1",
                    thread_id="t1",
                    sender="CFO <cfo@acme.example>",
                    recipient=email,
                    subject="Q4 budget sign-off",
                    snippet="Please review before 3 PM.",
                    date="2026-12-25",
                    unread=True,
                )
            ],
        )

        with patch(
            "app.services.dashboard_service.list_gmail_messages",
            new=AsyncMock(return_value=mock_gmail),
        ):
            res = client.get(
                "/api/dashboard/briefing",
                headers={"Authorization": f"Bearer {token}"},
                params={"business_id": biz_id, "length": "detailed"},
            )

        assert res.status_code == 200, res.text
        body = res.json()
        assert body["counts"]["pending_tasks"] == 2
        assert body["counts"]["overdue_tasks"] == 1
        assert body["counts"]["unread_emails"] == 1
        assert body["counts"]["upcoming_meetings"] == 1
        assert body["counts"]["customer_followups"] == 1
        assert body["counts"]["due_reminders"] == 1

        # Verify strict priority order
        categories = [p["category"] for p in body["priorities"]]
        assert categories == [
            "Overdue Task",
            "Unread Email",
            "High-Priority Task",
            "Today's Schedule",
            "Customer Follow-Up",
            "Due Reminder",
            "Business Intelligence",
        ]
        assert "Submit GST reconciliation" in body["spoken_script"]
        assert "Executive Standup" in body["spoken_script"]
    finally:
        _cleanup_users([email])


def test_briefing_preferences_and_business_isolation():
    email_a = f"brief-pref-a-{uuid.uuid4().hex[:8]}@example.com"
    email_b = f"brief-pref-b-{uuid.uuid4().hex[:8]}@example.com"
    try:
        token_a, _, biz_a = _register_user(email_a, "Brief Biz A")
        token_b, _, biz_b = _register_user(email_b, "Brief Biz B")
        headers_a = {"Authorization": f"Bearer {token_a}"}

        # Default preferences: auto_play_on_login is False
        def_res = client.get(
            "/api/dashboard/briefing/preferences",
            headers=headers_a,
            params={"business_id": biz_a},
        )
        assert def_res.status_code == 200
        assert def_res.json()["auto_play_on_login"] is False
        assert def_res.json()["briefing_length"] == "concise"

        # Save custom preferences
        put_res = client.put(
            "/api/dashboard/briefing/preferences",
            headers=headers_a,
            params={"business_id": biz_a},
            json={
                "auto_play_on_login": True,
                "voice_name": "Microsoft Zira",
                "speech_rate": 1.15,
                "briefing_length": "detailed",
            },
        )
        assert put_res.status_code == 200
        assert put_res.json()["auto_play_on_login"] is True
        assert put_res.json()["briefing_length"] == "detailed"

        # Re-read confirms persistence
        re_res = client.get(
            "/api/dashboard/briefing/preferences",
            headers=headers_a,
            params={"business_id": biz_a},
        )
        assert re_res.json()["voice_name"] == "Microsoft Zira"
        assert re_res.json()["speech_rate"] == 1.15

        # Cross-business isolation
        assert (
            client.get(
                "/api/dashboard/briefing",
                headers={"Authorization": f"Bearer {token_b}"},
                params={"business_id": biz_a},
            ).status_code
            == 403
        )
        assert (
            client.get(
                "/api/dashboard/briefing/preferences",
                headers={"Authorization": f"Bearer {token_b}"},
                params={"business_id": biz_a},
            ).status_code
            == 403
        )
    finally:
        _cleanup_users([email_a, email_b])
