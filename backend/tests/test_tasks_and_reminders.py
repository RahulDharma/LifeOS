"""Tests for Phase 8 Step 2: Complete Task and Reminder Management."""

import uuid
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy import delete

from app.db.session import SessionLocal
from app.main import app
from app.models.user import User
from app.models.workspace import Reminder

client = TestClient(app)


def _register_user(email: str, business_name: str) -> tuple[str, str, str]:
    res = client.post(
        "/api/auth/register",
        json={
            "email": email,
            "full_name": "Task Manager",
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


def test_task_crud_priorities_completion_and_reopening():
    email = f"task-crud-{uuid.uuid4().hex[:8]}@example.com"
    try:
        token, _, biz_id = _register_user(email, "Task CRUD Biz")
        headers = {"Authorization": f"Bearer {token}"}
        params = {"business_id": biz_id}

        # Create with critical priority and description
        create_res = client.post(
            "/api/dashboard/tasks",
            headers=headers,
            params=params,
            json={
                "title": "Approve vendor contract",
                "description": "Legal review complete, final sign-off needed.",
                "priority": "critical",
                "category": "Legal",
                "due_at": (datetime.now(timezone.utc) + timedelta(days=1)).isoformat(),
            },
        )
        assert create_res.status_code == 201, create_res.text
        created = create_res.json()
        assert created["priority"] == "critical"
        assert created["description"] == "Legal review complete, final sign-off needed."
        assert created["completed"] is False
        assert created["is_overdue"] is False

        # Edit task
        edit_res = client.put(
            f"/api/dashboard/tasks/{created['id']}",
            headers=headers,
            params=params,
            json={
                "title": "Approve enterprise vendor contract",
                "priority": "high",
                "description": "Updated pricing attached.",
            },
        )
        assert edit_res.status_code == 200, edit_res.text
        edited = edit_res.json()
        assert edited["title"] == "Approve enterprise vendor contract"
        assert edited["priority"] == "high"
        assert edited["description"] == "Updated pricing attached."

        # Complete and reopen
        comp_res = client.patch(
            f"/api/dashboard/tasks/{created['id']}",
            headers=headers,
            params=params,
            json={"completed": True},
        )
        assert comp_res.status_code == 200
        assert comp_res.json()["completed"] is True

        reopen_res = client.patch(
            f"/api/dashboard/tasks/{created['id']}",
            headers=headers,
            params=params,
            json={"completed": False},
        )
        assert reopen_res.status_code == 200
        assert reopen_res.json()["completed"] is False

        # Delete
        del_res = client.delete(
            f"/api/dashboard/tasks/{created['id']}",
            headers=headers,
            params=params,
        )
        assert del_res.status_code == 204

        list_res = client.get("/api/dashboard/tasks", headers=headers, params=params)
        assert list_res.status_code == 200
        assert list_res.json() == []
    finally:
        _cleanup_users([email])


def test_task_filtering_search_sort_and_overdue_detection():
    email = f"task-filter-{uuid.uuid4().hex[:8]}@example.com"
    try:
        token, _, biz_id = _register_user(email, "Filter Biz")
        headers = {"Authorization": f"Bearer {token}"}

        past_due = (datetime.now(timezone.utc) - timedelta(hours=3)).isoformat()
        future_due = (datetime.now(timezone.utc) + timedelta(days=2)).isoformat()

        r1 = client.post(
            "/api/dashboard/tasks",
            headers=headers,
            params={"business_id": biz_id},
            json={"title": "Overdue compliance filing", "priority": "critical", "due_at": past_due},
        )
        r2 = client.post(
            "/api/dashboard/tasks",
            headers=headers,
            params={"business_id": biz_id},
            json={"title": "Low priority cleanup", "priority": "low", "due_at": future_due},
        )
        r3 = client.post(
            "/api/dashboard/tasks",
            headers=headers,
            params={"business_id": biz_id},
            json={"title": "Completed audit item", "priority": "normal"},
        )
        assert r1.status_code == 201 and r2.status_code == 201 and r3.status_code == 201
        client.patch(
            f"/api/dashboard/tasks/{r3.json()['id']}",
            headers=headers,
            params={"business_id": biz_id},
            json={"completed": True},
        )

        # Overdue filter
        overdue = client.get(
            "/api/dashboard/tasks",
            headers=headers,
            params={"business_id": biz_id, "status": "overdue"},
        ).json()
        assert len(overdue) == 1
        assert overdue[0]["title"] == "Overdue compliance filing"
        assert overdue[0]["is_overdue"] is True

        # Completed filter
        completed = client.get(
            "/api/dashboard/tasks",
            headers=headers,
            params={"business_id": biz_id, "status": "completed"},
        ).json()
        assert len(completed) == 1
        assert completed[0]["title"] == "Completed audit item"

        # Search + Priority sort
        searched = client.get(
            "/api/dashboard/tasks",
            headers=headers,
            params={"business_id": biz_id, "q": "cleanup"},
        ).json()
        assert len(searched) == 1
        assert searched[0]["title"] == "Low priority cleanup"

        sorted_prio = client.get(
            "/api/dashboard/tasks",
            headers=headers,
            params={"business_id": biz_id, "status": "pending", "sort_by": "priority"},
        ).json()
        assert [t["priority"] for t in sorted_prio] == ["critical", "low"]
    finally:
        _cleanup_users([email])


def test_reminder_crud_filters_and_inbox_persistence():
    email = f"rem-crud-{uuid.uuid4().hex[:8]}@example.com"
    try:
        token, user_id, biz_id = _register_user(email, "Reminder Biz")
        headers = {"Authorization": f"Bearer {token}"}

        # Simulate a reminder created earlier from Unified Inbox
        db = SessionLocal()
        try:
            inbox_rem = Reminder(
                user_id=uuid.UUID(user_id),
                business_id=uuid.UUID(biz_id),
                title="Follow up on client email thread",
                remind_at=datetime.now(timezone.utc) - timedelta(minutes=15),
                status="pending",
            )
            db.add(inbox_rem)
            db.commit()
        finally:
            db.close()

        # Create upcoming reminder via API
        upcoming_at = (datetime.now(timezone.utc) + timedelta(days=2)).isoformat()
        create_res = client.post(
            "/api/dashboard/reminders",
            headers=headers,
            params={"business_id": biz_id},
            json={"title": "Prepare board slides", "remind_at": upcoming_at},
        )
        assert create_res.status_code == 201, create_res.text
        created = create_res.json()

        # Verify due filter shows Unified Inbox reminder
        due_list = client.get(
            "/api/dashboard/reminders",
            headers=headers,
            params={"business_id": biz_id, "status": "due"},
        ).json()
        assert len(due_list) == 1
        assert due_list[0]["title"] == "Follow up on client email thread"
        assert due_list[0]["is_due"] is True

        # Verify upcoming filter shows API-created reminder
        up_list = client.get(
            "/api/dashboard/reminders",
            headers=headers,
            params={"business_id": biz_id, "status": "upcoming"},
        ).json()
        assert len(up_list) == 1
        assert up_list[0]["id"] == created["id"]

        # Complete and dismiss
        comp_res = client.patch(
            f"/api/dashboard/reminders/{created['id']}",
            headers=headers,
            params={"business_id": biz_id},
            json={"status": "completed"},
        )
        assert comp_res.status_code == 200
        assert comp_res.json()["status"] == "completed"

        dismiss_res = client.patch(
            f"/api/dashboard/reminders/{due_list[0]['id']}",
            headers=headers,
            params={"business_id": biz_id},
            json={"status": "dismissed"},
        )
        assert dismiss_res.status_code == 200
        assert dismiss_res.json()["status"] == "dismissed"

        # Delete
        del_res = client.delete(
            f"/api/dashboard/reminders/{created['id']}",
            headers=headers,
            params={"business_id": biz_id},
        )
        assert del_res.status_code == 204
    finally:
        _cleanup_users([email])


def test_task_and_reminder_cross_user_isolation():
    email_a = f"iso-tr-a-{uuid.uuid4().hex[:8]}@example.com"
    email_b = f"iso-tr-b-{uuid.uuid4().hex[:8]}@example.com"
    try:
        token_a, _, biz_a = _register_user(email_a, "Owner A")
        token_b, _, biz_b = _register_user(email_b, "Owner B")

        task_a = client.post(
            "/api/dashboard/tasks",
            headers={"Authorization": f"Bearer {token_a}"},
            params={"business_id": biz_a},
            json={"title": "Private Task A", "priority": "high"},
        ).json()
        rem_a = client.post(
            "/api/dashboard/reminders",
            headers={"Authorization": f"Bearer {token_a}"},
            params={"business_id": biz_a},
            json={
                "title": "Private Reminder A",
                "remind_at": (datetime.now(timezone.utc) + timedelta(hours=4)).isoformat(),
            },
        ).json()

        # User B cannot edit or delete User A's task or reminder
        assert (
            client.put(
                f"/api/dashboard/tasks/{task_a['id']}",
                headers={"Authorization": f"Bearer {token_b}"},
                params={"business_id": biz_a},
                json={"title": "Hijacked"},
            ).status_code
            == 403
        )
        assert (
            client.delete(
                f"/api/dashboard/tasks/{task_a['id']}",
                headers={"Authorization": f"Bearer {token_b}"},
                params={"business_id": biz_b},
            ).status_code
            == 404
        )
        assert (
            client.patch(
                f"/api/dashboard/reminders/{rem_a['id']}",
                headers={"Authorization": f"Bearer {token_b}"},
                params={"business_id": biz_a},
                json={"status": "dismissed"},
            ).status_code
            == 403
        )
        assert (
            client.delete(
                f"/api/dashboard/reminders/{rem_a['id']}",
                headers={"Authorization": f"Bearer {token_b}"},
                params={"business_id": biz_b},
            ).status_code
            == 404
        )
    finally:
        _cleanup_users([email_a, email_b])
