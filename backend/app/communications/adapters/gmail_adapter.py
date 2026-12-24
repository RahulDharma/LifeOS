from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.communications.adapters.base import BaseCommunicationAdapter
from app.communications.schemas import (
    CommunicationPriority,
    SourceStatusInfo,
    UnifiedCommunicationDetail,
    UnifiedCommunicationItem,
)
from app.integrations.gmail_service import get_message_detail, list_messages
from app.integrations.google_oauth import get_connection_status


def _parse_email_date(raw_date: str) -> datetime:
    if not raw_date:
        return datetime.now(timezone.utc)
    try:
        dt = parsedate_to_datetime(raw_date)
        if dt.tzinfo is None:
            return dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except Exception:
        return datetime.now(timezone.utc)


def heuristic_priority(title: str, snippet: str, unread: bool) -> CommunicationPriority:
    text = f"{title} {snippet}".lower()
    if any(k in text for k in ("urgent", "asap", "immediately", "critical", "overdue", "escalation", "outage")):
        return "critical" if unread else "high"
    if any(k in text for k in ("invoice", "contract", "proposal", "deadline", "payment", "pricing", "approval")):
        return "high"
    if unread:
        return "normal"
    return "low"


class GmailCommunicationAdapter(BaseCommunicationAdapter):
    source_name = "gmail"

    async def fetch_items(
        self,
        db: Session,
        *,
        user_id: UUID,
        business_id: UUID,
        limit: int = 30,
    ) -> tuple[list[UnifiedCommunicationItem], SourceStatusInfo]:
        conn = get_connection_status(
            db, user_id=user_id, business_id=business_id, provider="gmail"
        )
        if not conn.connected:
            return [], SourceStatusInfo(
                connected=False,
                status=conn.status,
                account_email=conn.account_email,
            )

        try:
            res = await list_messages(
                db,
                user_id=user_id,
                business_id=business_id,
                max_results=min(max(1, limit), 40),
            )
        except HTTPException as exc:
            return [], SourceStatusInfo(
                connected=True,
                status="error",
                account_email=conn.account_email,
                error=str(exc.detail),
            )
        except Exception as exc:
            return [], SourceStatusInfo(
                connected=True,
                status="error",
                account_email=conn.account_email,
                error=f"Gmail temporarily unavailable: {exc}",
            )

        items: list[UnifiedCommunicationItem] = []
        for msg in res.messages:
            items.append(
                UnifiedCommunicationItem(
                    id=f"gmail:{msg.id}",
                    source="gmail",
                    record_type="message",
                    source_record_id=msg.id,
                    thread_id=msg.thread_id,
                    thread_count=1,
                    sender=msg.sender,
                    recipient=msg.recipient,
                    title=msg.subject,
                    preview=msg.snippet,
                    timestamp=_parse_email_date(msg.date),
                    unread=msg.unread,
                    priority=heuristic_priority(msg.subject, msg.snippet, msg.unread),
                    metadata={"date_raw": msg.date},
                )
            )
        return items, SourceStatusInfo(
            connected=True,
            status="connected",
            account_email=conn.account_email,
        )

    async def fetch_detail(
        self,
        db: Session,
        *,
        user_id: UUID,
        business_id: UUID,
        source_record_id: str,
    ) -> UnifiedCommunicationDetail:
        d = await get_message_detail(
            db,
            user_id=user_id,
            business_id=business_id,
            message_id=source_record_id,
        )
        return UnifiedCommunicationDetail(
            id=f"gmail:{d.id}",
            source="gmail",
            record_type="message",
            source_record_id=d.id,
            thread_id=d.thread_id,
            thread_count=1,
            sender=d.sender,
            recipient=d.recipient,
            title=d.subject,
            preview=d.snippet,
            timestamp=_parse_email_date(d.date),
            unread=d.unread,
            priority=heuristic_priority(d.subject, d.body_text or d.snippet, d.unread),
            body_text=d.body_text,
            body_html=d.body_html,
            labels=d.labels,
            metadata={"cc": d.cc, "message_id_header": d.message_id_header},
        )
