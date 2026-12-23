import base64
from email.message import EmailMessage
from email.utils import getaddresses, parseaddr
import re
from uuid import UUID

import httpx
from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.integrations.google_oauth import get_valid_access_token
from app.models.governance import ConnectedIntegration
from app.integrations.schemas import (
    GmailMessageDetailResponse,
    GmailMessageListResponse,
    GmailMessageSummary,
)

GMAIL_MESSAGES_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages"

_SCRIPT_OR_DANGEROUS_TAG_RE = re.compile(
    r"<\s*(script|iframe|object|embed|form|meta|link)\b[^>]*>.*?<\s*/\s*\1\s*>|<\s*(script|iframe|object|embed|meta|link)\b[^>]*/?>",
    flags=re.IGNORECASE | re.DOTALL,
)
_EVENT_HANDLER_RE = re.compile(r"\s+on[a-z]+\s*=\s*(['\"]).*?\1|\s+on[a-z]+\s*=[^\s>]+", flags=re.IGNORECASE)
_JS_HREF_RE = re.compile(r"(href|src)\s*=\s*(['\"])\s*javascript:[^'\"]*\2", flags=re.IGNORECASE)


def sanitize_email_html(raw_html: str) -> str:
    """Strip scripts, embeds, event handlers, and javascript: URLs from email HTML."""
    cleaned = _SCRIPT_OR_DANGEROUS_TAG_RE.sub("", raw_html)
    cleaned = _EVENT_HANDLER_RE.sub("", cleaned)
    cleaned = _JS_HREF_RE.sub(r'\1="#"', cleaned)
    return cleaned


def _decode_base64url(data: str) -> str:
    if not data:
        return ""
    padded = data + "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(padded.encode("ascii")).decode("utf-8", errors="replace")


def _header_map(headers: list[dict]) -> dict[str, str]:
    return {str(h.get("name", "")).lower(): str(h.get("value", "")) for h in headers}


def _extract_mime_bodies(payload: dict) -> tuple[str, str | None]:
    plain_parts: list[str] = []
    html_parts: list[str] = []

    def walk(part: dict) -> None:
        mime_type = str(part.get("mimeType", "")).lower()
        body_data = (part.get("body") or {}).get("data")

        if mime_type == "text/plain" and body_data:
            plain_parts.append(_decode_base64url(body_data))
        elif mime_type == "text/html" and body_data:
            html_parts.append(_decode_base64url(body_data))

        for sub in part.get("parts") or []:
            walk(sub)

    walk(payload)
    body_text = "\n".join(plain_parts).strip()
    body_html = sanitize_email_html("\n".join(html_parts).strip()) if html_parts else None
    if not body_text and body_html:
        body_text = re.sub(r"<[^>]+>", " ", body_html)
        body_text = re.sub(r"\s+", " ", body_text).strip()
    return body_text, body_html


async def list_messages(
    db: Session,
    *,
    user_id: UUID,
    business_id: UUID,
    max_results: int = 15,
    page_token: str | None = None,
    query: str | None = None,
    unread_only: bool = False,
) -> GmailMessageListResponse:
    access_token = await get_valid_access_token(db, user_id=user_id, business_id=business_id)
    headers = {"Authorization": f"Bearer {access_token}"}

    params: dict[str, str | int] = {"maxResults": max_results}
    if page_token:
        params["pageToken"] = page_token
    q_parts: list[str] = []
    if query and query.strip():
        q_parts.append(query.strip())
    if unread_only:
        q_parts.append("is:unread")
    if q_parts:
        params["q"] = " ".join(q_parts)

    async with httpx.AsyncClient(timeout=20.0) as client:
        list_resp = await client.get(GMAIL_MESSAGES_URL, headers=headers, params=params)
        if list_resp.status_code == 401:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Gmail authorization expired or revoked. Please reconnect.",
            )
        if list_resp.status_code >= 400:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Failed to list Gmail messages.",
            )

        list_data = list_resp.json()
        raw_items = list_data.get("messages") or []

        summaries: list[GmailMessageSummary] = []
        for item in raw_items:
            msg_id = item["id"]
            meta_resp = await client.get(
                f"{GMAIL_MESSAGES_URL}/{msg_id}",
                headers=headers,
                params=[
                    ("format", "metadata"),
                    ("metadataHeaders", "From"),
                    ("metadataHeaders", "To"),
                    ("metadataHeaders", "Subject"),
                    ("metadataHeaders", "Date"),
                ],
            )
            if meta_resp.status_code >= 400:
                continue
            msg_data = meta_resp.json()
            hmap = _header_map((msg_data.get("payload") or {}).get("headers") or [])
            labels = msg_data.get("labelIds") or []
            summaries.append(
                GmailMessageSummary(
                    id=msg_id,
                    thread_id=msg_data.get("threadId", msg_id),
                    sender=hmap.get("from", "Unknown sender"),
                    recipient=hmap.get("to", ""),
                    subject=hmap.get("subject", "(No subject)"),
                    date=hmap.get("date", ""),
                    snippet=msg_data.get("snippet", ""),
                    unread="UNREAD" in labels,
                )
            )

    return GmailMessageListResponse(
        messages=summaries,
        next_page_token=list_data.get("nextPageToken"),
        result_size_estimate=int(list_data.get("resultSizeEstimate", len(summaries))),
    )


async def get_message_detail(
    db: Session,
    *,
    user_id: UUID,
    business_id: UUID,
    message_id: str,
) -> GmailMessageDetailResponse:
    access_token = await get_valid_access_token(db, user_id=user_id, business_id=business_id)
    headers = {"Authorization": f"Bearer {access_token}"}

    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.get(
            f"{GMAIL_MESSAGES_URL}/{message_id}",
            headers=headers,
            params={"format": "full"},
        )
    if resp.status_code == 404:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Gmail message not found")
    if resp.status_code == 401:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Gmail authorization expired or revoked. Please reconnect.",
        )
    if resp.status_code >= 400:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Failed to retrieve Gmail message details.",
        )

    data = resp.json()
    payload = data.get("payload") or {}
    hmap = _header_map(payload.get("headers") or [])
    labels = data.get("labelIds") or []
    body_text, body_html = _extract_mime_bodies(payload)

    return GmailMessageDetailResponse(
        id=data["id"],
        thread_id=data.get("threadId", data["id"]),
        sender=hmap.get("from", "Unknown sender"),
        recipient=hmap.get("to", ""),
        subject=hmap.get("subject", "(No subject)"),
        date=hmap.get("date", ""),
        snippet=data.get("snippet", ""),
        unread="UNREAD" in labels,
        body_text=body_text,
        body_html=body_html,
        labels=labels,
        cc=hmap.get("cc", ""),
        message_id_header=hmap.get("message-id") or None,
        references_header=hmap.get("references") or None,
    )


def has_gmail_send_scope(db: Session, *, user_id: UUID, business_id: UUID) -> bool:
    record = db.execute(
        select(ConnectedIntegration).where(
            ConnectedIntegration.user_id == user_id,
            ConnectedIntegration.business_id == business_id,
            ConnectedIntegration.provider == "gmail",
            ConnectedIntegration.status == "connected",
        )
    ).scalar_one_or_none()
    if record is None:
        return False
    return "https://www.googleapis.com/auth/gmail.send" in list(record.scopes or [])


def validate_email_list(emails: list[str]) -> list[str]:
    cleaned: list[str] = []
    for raw in emails:
        _, addr = parseaddr(raw.strip())
        if not addr or "@" not in addr or "." not in addr.split("@")[-1]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid email address: {raw}",
            )
        cleaned.append(addr)
    return cleaned


def extract_email_addresses(header_value: str) -> list[str]:
    return [addr for _, addr in getaddresses([header_value]) if addr and "@" in addr]


def build_mime_raw(
    *,
    to: list[str],
    cc: list[str] | None = None,
    bcc: list[str] | None = None,
    subject: str,
    body: str,
    in_reply_to: str | None = None,
    references: str | None = None,
) -> str:
    msg = EmailMessage()
    msg["To"] = ", ".join(validate_email_list(to))
    if cc:
        msg["Cc"] = ", ".join(validate_email_list(cc))
    if bcc:
        msg["Bcc"] = ", ".join(validate_email_list(bcc))
    msg["Subject"] = subject.strip()
    if in_reply_to:
        msg["In-Reply-To"] = in_reply_to.strip()
    if references:
        msg["References"] = references.strip()
    msg.set_content(body)
    return base64.urlsafe_b64encode(msg.as_bytes()).decode("ascii")


async def send_gmail_message(
    db: Session,
    *,
    user_id: UUID,
    business_id: UUID,
    to: list[str],
    cc: list[str] | None = None,
    bcc: list[str] | None = None,
    subject: str,
    body: str,
    thread_id: str | None = None,
    in_reply_to: str | None = None,
    references: str | None = None,
) -> dict:
    if not has_gmail_send_scope(db, user_id=user_id, business_id=business_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Gmail send permission (gmail.send) is not granted. Please authorize Gmail Send first.",
        )

    access_token = await get_valid_access_token(db, user_id=user_id, business_id=business_id)
    raw_b64 = build_mime_raw(
        to=to,
        cc=cc,
        bcc=bcc,
        subject=subject,
        body=body,
        in_reply_to=in_reply_to,
        references=references,
    )
    payload: dict = {"raw": raw_b64}
    if thread_id:
        payload["threadId"] = thread_id

    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.post(
            f"{GMAIL_MESSAGES_URL}/send",
            headers={"Authorization": f"Bearer {access_token}"},
            json=payload,
        )
    if resp.status_code == 401:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Gmail authorization expired or revoked. Please reconnect.",
        )
    if resp.status_code == 403:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Gmail rejected send due to missing gmail.send permission.",
        )
    if resp.status_code == 429:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Gmail API rate limit exceeded. Please try again shortly.",
        )
    if resp.status_code >= 400:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Gmail send failed with status {resp.status_code}.",
        )
    return resp.json()
