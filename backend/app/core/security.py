"""Security utilities, Argon2 hashing, JWT tokens, Fernet encryption, and approval primitives."""

import base64
import hashlib
import secrets
from datetime import datetime, timedelta, timezone
from enum import Enum
from typing import Any

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError
from cryptography.fernet import Fernet, InvalidToken

from app.core.config import settings

_password_hasher = PasswordHasher()


class ActionRiskLevel(str, Enum):
    READ_ONLY = "read_only"
    LOW = "low"
    SENSITIVE = "sensitive"


SENSITIVE_ACTION_TYPES = frozenset({
    "send_email",
    "cancel_meeting",
    "book_appointment",
    "make_payment",
    "modify_business_record",
})


def requires_user_approval(action_type: str) -> bool:
    """Return True if an action type must be explicitly approved by the user."""
    return action_type in SENSITIVE_ACTION_TYPES


def hash_password(password: str) -> str:
    """Hash a plain-text password using Argon2."""
    return _password_hasher.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify a plain-text password against an Argon2 hash."""
    try:
        return _password_hasher.verify(hashed_password, plain_password)
    except (VerifyMismatchError, InvalidHashError):
        return False


def create_access_token(subject: str, extra_claims: dict[str, Any] | None = None) -> str:
    """Create a signed JWT access token."""
    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(minutes=settings.access_token_expire_minutes)
    payload: dict[str, Any] = {
        "sub": subject,
        "type": "access",
        "iat": now,
        "exp": expires_at,
    }
    if extra_claims:
        payload.update(extra_claims)
    return jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)


def create_refresh_token(subject: str) -> str:
    """Create a signed JWT refresh token."""
    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(days=settings.refresh_token_expire_days)
    payload: dict[str, Any] = {
        "sub": subject,
        "type": "refresh",
        "iat": now,
        "exp": expires_at,
    }
    return jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)


def decode_token(token: str, expected_type: str = "access") -> dict[str, Any]:
    """Decode and validate a JWT token and verify its token type."""
    payload = jwt.decode(
        token,
        settings.jwt_secret_key,
        algorithms=[settings.jwt_algorithm],
    )
    if payload.get("type") != expected_type:
        raise jwt.InvalidTokenError("Invalid token type")
    return payload


def _get_fernet() -> Fernet:
    configured = settings.integrations_encryption_key.strip()
    if configured:
        return Fernet(configured.encode("utf-8"))
    digest = hashlib.sha256(settings.jwt_secret_key.encode("utf-8")).digest()
    derived_key = base64.urlsafe_b64encode(digest)
    return Fernet(derived_key)


def encrypt_secret(plaintext: str) -> str:
    """Encrypt integration credentials at rest using Fernet."""
    return _get_fernet().encrypt(plaintext.encode("utf-8")).decode("utf-8")


def decrypt_secret(ciphertext: str) -> str:
    """Decrypt integration credentials from storage."""
    try:
        return _get_fernet().decrypt(ciphertext.encode("utf-8")).decode("utf-8")
    except InvalidToken as exc:
        raise ValueError("Unable to decrypt stored integration credentials") from exc


def create_oauth_state_token(
    user_id: str,
    business_id: str,
    provider: str = "gmail",
) -> str:
    """Create a short-lived signed OAuth state token for CSRF protection."""
    now = datetime.now(timezone.utc)
    payload = {
        "sub": user_id,
        "biz": business_id,
        "provider": provider,
        "nonce": secrets.token_urlsafe(16),
        "type": "oauth_state",
        "iat": now,
        "exp": now + timedelta(minutes=10),
    }
    return jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)


def decode_oauth_state_token(state: str) -> dict[str, Any]:
    """Validate signed OAuth state token."""
    return decode_token(state, expected_type="oauth_state")
