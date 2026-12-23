from uuid import UUID

from sqlalchemy.orm import Session

from app.integrations.gmail_service import get_message_detail, list_messages
from app.integrations.google_oauth import get_connection_status


def classify_communication_intent(instruction: str) -> dict:
    lowered = instruction.lower()
    is_draft = any(
        kw in lowered
        for kw in ("draft", "write", "compose", "reply", "follow-up", "follow up", "send")
    )
    is_send_request = any(kw in lowered for kw in ("send ", "reply to", "send an email"))
    wants_unread = "unread" in lowered
    wants_inbox_read = any(
        kw in lowered
        for kw in ("inbox", "unread", "summarize", "summary", "urgent", "emails", "messages", "replies")
    )
    urgency = "high" if any(kw in lowered for kw in ("urgent", "delayed", "asap", "immediately")) else "normal"
    return {
        "mode": "draft_and_propose" if is_draft else "summarize_and_triage",
        "requires_external_approval": is_send_request or is_draft,
        "wants_unread": wants_unread,
        "wants_inbox_read": wants_inbox_read,
        "urgency": urgency,
    }


async def fetch_gmail_context_for_agent(
    db: Session,
    *,
    user_id: UUID,
    business_id: UUID,
    unread_only: bool = False,
    message_id: str | None = None,
    max_results: int = 8,
) -> dict:
    status = get_connection_status(db, user_id=user_id, business_id=business_id)
    if not status.connected:
        return {
            "gmail_connected": False,
            "account_email": None,
            "messages": [],
            "selected_message": None,
        }

    if message_id:
        detail = await get_message_detail(
            db,
            user_id=user_id,
            business_id=business_id,
            message_id=message_id,
        )
        return {
            "gmail_connected": True,
            "account_email": status.account_email,
            "messages": [],
            "selected_message": {
                "id": detail.id,
                "sender": detail.sender,
                "recipient": detail.recipient,
                "subject": detail.subject,
                "date": detail.date,
                "unread": detail.unread,
                "body_text": detail.body_text[:2500],
            },
        }

    listed = await list_messages(
        db,
        user_id=user_id,
        business_id=business_id,
        max_results=max_results,
        unread_only=unread_only,
    )
    return {
        "gmail_connected": True,
        "account_email": status.account_email,
        "messages": [m.model_dump() for m in listed.messages],
        "selected_message": None,
    }
