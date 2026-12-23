import json
from datetime import datetime, timedelta, timezone
from typing import Literal
from urllib.parse import urlencode, urlparse
from uuid import UUID

import httpx
import jwt
from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import (
    create_oauth_state_token,
    decode_oauth_state_token,
    decrypt_secret,
    encrypt_secret,
)
from app.integrations.schemas import GoogleConnectionStatusResponse
from app.models.governance import ConnectedIntegration
from app.models.user import Business, User, UserPermission

GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_REVOKE_URL = "https://oauth2.googleapis.com/revoke"
GMAIL_PROFILE_URL = "https://gmail.googleapis.com/gmail/v1/users/me/profile"
CALENDAR_PRIMARY_URL = "https://www.googleapis.com/calendar/v3/calendars/primary"
DRIVE_ABOUT_URL = "https://www.googleapis.com/drive/v3/about"
CONTACTS_ME_URL = "https://people.googleapis.com/v1/people/me"

GoogleProviderType = Literal["gmail", "google_calendar", "google_drive", "google_contacts"]

GMAIL_SCOPES = ["https://www.googleapis.com/auth/gmail.readonly"]
GMAIL_SEND_SCOPES = [
    "https://www.googleapis.com/auth/gmail.readonly",
    "https://www.googleapis.com/auth/gmail.send",
]
CALENDAR_SCOPES = ["https://www.googleapis.com/auth/calendar.readonly"]
CALENDAR_EVENTS_SCOPES = [
    "https://www.googleapis.com/auth/calendar.readonly",
    "https://www.googleapis.com/auth/calendar.events",
]
DRIVE_SCOPES = ["https://www.googleapis.com/auth/drive.readonly"]
CONTACTS_SCOPES = ["https://www.googleapis.com/auth/contacts.readonly"]

PROVIDER_SCOPES: dict[str, list[str]] = {
    "gmail": GMAIL_SCOPES,
    "gmail_send": GMAIL_SEND_SCOPES,
    "google_calendar": CALENDAR_SCOPES,
    "google_drive": DRIVE_SCOPES,
    "google_contacts": CONTACTS_SCOPES,
}


def _validate_google_oauth_config() -> None:
    if not settings.google_client_id.strip() or not settings.google_client_secret.strip():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google OAuth credentials are not configured on the server.",
        )
    parsed = urlparse(settings.google_redirect_uri.strip())
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Invalid GOOGLE_REDIRECT_URI configuration.",
        )


def build_authorization_url(
    *,
    user_id: UUID,
    business_id: UUID,
    provider: GoogleProviderType = "gmail",
    include_send: bool = False,
    include_calendar_events: bool = False,
) -> tuple[str, str]:
    _validate_google_oauth_config()
    if provider == "gmail" and include_send:
        scopes = GMAIL_SEND_SCOPES
    elif provider == "google_calendar" and include_calendar_events:
        scopes = CALENDAR_EVENTS_SCOPES
    else:
        scopes = PROVIDER_SCOPES[provider]
    state = create_oauth_state_token(str(user_id), str(business_id), provider=provider)
    params = {
        "client_id": settings.google_client_id.strip(),
        "redirect_uri": settings.google_redirect_uri.strip(),
        "response_type": "code",
        "scope": " ".join(scopes),
        "access_type": "offline",
        "prompt": "consent",
        "include_granted_scopes": "true",
        "state": state,
    }
    return f"{GOOGLE_AUTH_URL}?{urlencode(params)}", state


async def exchange_code_for_tokens(code: str) -> dict:
    _validate_google_oauth_config()
    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.post(
            GOOGLE_TOKEN_URL,
            data={
                "code": code,
                "client_id": settings.google_client_id.strip(),
                "client_secret": settings.google_client_secret.strip(),
                "redirect_uri": settings.google_redirect_uri.strip(),
                "grant_type": "authorization_code",
            },
        )
    if resp.status_code >= 400:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Failed to exchange Google authorization code.",
        )
    return resp.json()


async def refresh_google_access_token(refresh_token: str) -> dict:
    _validate_google_oauth_config()
    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.post(
            GOOGLE_TOKEN_URL,
            data={
                "refresh_token": refresh_token,
                "client_id": settings.google_client_id.strip(),
                "client_secret": settings.google_client_secret.strip(),
                "grant_type": "refresh_token",
            },
        )
    if resp.status_code >= 400:
        raise ValueError("Google refresh token was rejected or revoked.")
    return resp.json()


async def fetch_gmail_profile_email(access_token: str) -> str | None:
    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.get(
            GMAIL_PROFILE_URL,
            headers={"Authorization": f"Bearer {access_token}"},
        )
    if resp.status_code >= 400:
        return None
    return resp.json().get("emailAddress")


async def fetch_calendar_profile_email(access_token: str) -> str | None:
    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.get(
            CALENDAR_PRIMARY_URL,
            headers={"Authorization": f"Bearer {access_token}"},
        )
    if resp.status_code >= 400:
        return None
    return resp.json().get("id") or resp.json().get("summary")


async def fetch_drive_profile_email(access_token: str) -> str | None:
    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.get(
            DRIVE_ABOUT_URL,
            params={"fields": "user(emailAddress,displayName)"},
            headers={"Authorization": f"Bearer {access_token}"},
        )
    if resp.status_code >= 400:
        return None
    user_info = resp.json().get("user") or {}
    return user_info.get("emailAddress")


async def fetch_contacts_profile_email(access_token: str) -> str | None:
    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.get(
            CONTACTS_ME_URL,
            params={"personFields": "emailAddresses,names"},
            headers={"Authorization": f"Bearer {access_token}"},
        )
    if resp.status_code >= 400:
        return None
    emails = resp.json().get("emailAddresses") or []
    return emails[0].get("value") if emails else None


def save_google_connection(
    db: Session,
    *,
    user_id: UUID,
    business_id: UUID,
    provider: GoogleProviderType,
    token_payload: dict,
    account_email: str | None,
) -> ConnectedIntegration:
    access_token = token_payload.get("access_token")
    if not access_token:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Google token response missing access_token.",
        )

    existing = db.execute(
        select(ConnectedIntegration).where(
            ConnectedIntegration.user_id == user_id,
            ConnectedIntegration.business_id == business_id,
            ConnectedIntegration.provider == provider,
        )
    ).scalar_one_or_none()

    refresh_token = token_payload.get("refresh_token")
    if not refresh_token and existing and existing.encrypted_credentials:
        try:
            prev = json.loads(decrypt_secret(existing.encrypted_credentials))
            refresh_token = prev.get("refresh_token")
        except ValueError:
            refresh_token = None

    expires_in = int(token_payload.get("expires_in", 3600))
    expires_at = datetime.now(timezone.utc) + timedelta(seconds=expires_in)
    raw_scope = str(token_payload.get("scope") or "").strip()
    if raw_scope:
        scopes = [s for s in raw_scope.split() if s]
    else:
        scopes = PROVIDER_SCOPES[provider]

    encrypted = encrypt_secret(
        json.dumps(
            {
                "access_token": access_token,
                "refresh_token": refresh_token,
            }
        )
    )

    if existing is None:
        record = ConnectedIntegration(
            user_id=user_id,
            business_id=business_id,
            provider=provider,
            account_email=account_email,
            status="connected",
            encrypted_credentials=encrypted,
            scopes=scopes,
            expires_at=expires_at,
        )
        db.add(record)
    else:
        record = existing
        record.account_email = account_email or record.account_email
        record.status = "connected"
        record.encrypted_credentials = encrypted
        record.scopes = scopes
        record.expires_at = expires_at

    db.commit()
    db.refresh(record)
    return record


# Backward-compatible alias for Gmail tests/callers
def save_gmail_connection(
    db: Session,
    *,
    user_id: UUID,
    business_id: UUID,
    token_payload: dict,
    account_email: str | None,
) -> ConnectedIntegration:
    return save_google_connection(
        db,
        user_id=user_id,
        business_id=business_id,
        provider="gmail",
        token_payload=token_payload,
        account_email=account_email,
    )


async def handle_oauth_callback(
    db: Session,
    *,
    code: str,
    state: str,
) -> ConnectedIntegration:
    try:
        state_payload = decode_oauth_state_token(state)
        user_id = UUID(str(state_payload["sub"]))
        business_id = UUID(str(state_payload["biz"]))
        raw_provider = str(state_payload.get("provider", "gmail"))
        if raw_provider not in ("gmail", "google_calendar", "google_drive", "google_contacts"):
            raise ValueError("Invalid provider")
        provider: GoogleProviderType = raw_provider  # type: ignore[assignment]
    except (jwt.PyJWTError, KeyError, ValueError):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired OAuth state parameter.",
        )

    user = db.execute(select(User).where(User.id == user_id, User.is_active.is_(True))).scalar_one_or_none()
    business = db.execute(
        select(Business).where(Business.id == business_id, Business.is_active.is_(True))
    ).scalar_one_or_none()
    if user is None or business is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="OAuth state does not match an active user and business.",
        )

    if business.owner_id != user.id:
        perm = db.execute(
            select(UserPermission).where(
                UserPermission.user_id == user.id,
                UserPermission.business_id == business.id,
            )
        ).scalar_one_or_none()
        if perm is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="User is not authorized for this business.",
            )

    tokens = await exchange_code_for_tokens(code)
    if provider == "google_calendar":
        email = await fetch_calendar_profile_email(tokens["access_token"])
    elif provider == "google_drive":
        email = await fetch_drive_profile_email(tokens["access_token"])
    elif provider == "google_contacts":
        email = await fetch_contacts_profile_email(tokens["access_token"])
    else:
        email = await fetch_gmail_profile_email(tokens["access_token"])

    return save_google_connection(
        db,
        user_id=user.id,
        business_id=business.id,
        provider=provider,
        token_payload=tokens,
        account_email=email,
    )


def get_connection_status(
    db: Session,
    *,
    user_id: UUID,
    business_id: UUID,
    provider: GoogleProviderType = "gmail",
) -> GoogleConnectionStatusResponse:
    record = db.execute(
        select(ConnectedIntegration).where(
            ConnectedIntegration.user_id == user_id,
            ConnectedIntegration.business_id == business_id,
            ConnectedIntegration.provider == provider,
        )
    ).scalar_one_or_none()

    if record is None:
        return GoogleConnectionStatusResponse(
            provider=provider,
            connected=False,
            status="disconnected",
        )

    return GoogleConnectionStatusResponse(
        provider=provider,
        connected=(record.status == "connected"),
        status=record.status,
        account_email=record.account_email,
        scopes=list(record.scopes or []),
        expires_at=record.expires_at,
    )


async def get_valid_access_token(
    db: Session,
    *,
    user_id: UUID,
    business_id: UUID,
    provider: GoogleProviderType = "gmail",
) -> str:
    label = "Google Calendar" if provider == "google_calendar" else "Gmail"
    record = db.execute(
        select(ConnectedIntegration).where(
            ConnectedIntegration.user_id == user_id,
            ConnectedIntegration.business_id == business_id,
            ConnectedIntegration.provider == provider,
        )
    ).scalar_one_or_none()

    if record is None or record.status != "connected" or not record.encrypted_credentials:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"{label} is not connected for this workspace.",
        )

    try:
        creds = json.loads(decrypt_secret(record.encrypted_credentials))
    except (ValueError, json.JSONDecodeError):
        record.status = "expired"
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Stored {label} credentials could not be decrypted. Please reconnect.",
        )

    access_token = creds.get("access_token")
    refresh_token = creds.get("refresh_token")

    now = datetime.now(timezone.utc)
    needs_refresh = (
        not access_token
        or record.expires_at is None
        or record.expires_at <= now + timedelta(seconds=60)
    )

    if needs_refresh:
        if not refresh_token:
            record.status = "expired"
            db.commit()
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=f"{label} access token expired and no refresh token is available. Please reconnect.",
            )
        try:
            refreshed = await refresh_google_access_token(refresh_token)
            access_token = refreshed["access_token"]
            expires_in = int(refreshed.get("expires_in", 3600))
            record.expires_at = now + timedelta(seconds=expires_in)
            record.encrypted_credentials = encrypt_secret(
                json.dumps(
                    {
                        "access_token": access_token,
                        "refresh_token": refreshed.get("refresh_token", refresh_token),
                    }
                )
            )
            db.commit()
        except Exception:
            record.status = "expired"
            db.commit()
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=f"{label} authorization expired or was revoked. Please reconnect.",
            )

    return str(access_token)


async def disconnect_google_integration(
    db: Session,
    *,
    user_id: UUID,
    business_id: UUID,
    provider: GoogleProviderType = "gmail",
) -> GoogleConnectionStatusResponse:
    record = db.execute(
        select(ConnectedIntegration).where(
            ConnectedIntegration.user_id == user_id,
            ConnectedIntegration.business_id == business_id,
            ConnectedIntegration.provider == provider,
        )
    ).scalar_one_or_none()

    if record is None:
        return GoogleConnectionStatusResponse(
            provider=provider,
            connected=False,
            status="disconnected",
        )

    if record.encrypted_credentials:
        try:
            creds = json.loads(decrypt_secret(record.encrypted_credentials))
            token_to_revoke = creds.get("refresh_token") or creds.get("access_token")
            if token_to_revoke:
                async with httpx.AsyncClient(timeout=10.0) as client:
                    await client.post(GOOGLE_REVOKE_URL, params={"token": token_to_revoke})
        except Exception:
            pass

    record.status = "disconnected"
    record.encrypted_credentials = None
    record.expires_at = None
    db.commit()

    return GoogleConnectionStatusResponse(
        provider=provider,
        connected=False,
        status="disconnected",
        account_email=record.account_email,
        scopes=[],
        expires_at=None,
    )


async def disconnect_gmail(
    db: Session,
    *,
    user_id: UUID,
    business_id: UUID,
) -> GoogleConnectionStatusResponse:
    return await disconnect_google_integration(
        db,
        user_id=user_id,
        business_id=business_id,
        provider="gmail",
    )
