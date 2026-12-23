from datetime import datetime, timezone
from uuid import UUID

import jwt
from fastapi import HTTPException, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    verify_password,
)
from app.models.user import Business, User, UserPermission
from app.models.workspace import Task
from app.schemas.auth import (
    BusinessCreateRequest,
    BusinessResponse,
    LoginRequest,
    RegisterRequest,
    TokenResponse,
    UserResponse,
)


def list_user_businesses(db: Session, user_id: UUID) -> list[Business]:
    stmt = (
        select(Business)
        .outerjoin(UserPermission, UserPermission.business_id == Business.id)
        .where(
            Business.is_active.is_(True),
            or_(Business.owner_id == user_id, UserPermission.user_id == user_id),
        )
        .distinct()
        .order_by(Business.created_at.asc())
    )
    return list(db.execute(stmt).scalars().all())


def _build_token_response(db: Session, user: User) -> TokenResponse:
    businesses = list_user_businesses(db, user.id)
    access_token = create_access_token(str(user.id), extra_claims={"email": user.email})
    refresh_token = create_refresh_token(str(user.id))
    return TokenResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        expires_in_minutes=settings.access_token_expire_minutes,
        user=UserResponse.model_validate(user),
        businesses=[BusinessResponse.model_validate(b) for b in businesses],
    )


def register_user(db: Session, payload: RegisterRequest) -> TokenResponse:
    normalized_email = payload.email.strip().lower()
    existing = db.execute(select(User).where(User.email == normalized_email)).scalar_one_or_none()
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists",
        )

    user = User(
        email=normalized_email,
        full_name=payload.full_name.strip(),
        hashed_password=hash_password(payload.password),
        last_login_at=datetime.now(timezone.utc),
    )
    db.add(user)
    db.flush()

    business = Business(
        owner_id=user.id,
        name=payload.business_name.strip(),
    )
    db.add(business)
    db.flush()

    permission = UserPermission(
        user_id=user.id,
        business_id=business.id,
        role="owner",
        can_approve_sensitive_actions=True,
        allowed_agents=["*"],
    )
    db.add(permission)

    starter_tasks = [
        Task(
            user_id=user.id,
            business_id=business.id,
            title="Review today's executive priorities",
            due_label="Today, 10:00 AM",
            priority="high",
            category="Executive",
            completed=False,
        ),
        Task(
            user_id=user.id,
            business_id=business.id,
            title="Approve Q1 enterprise proposal for Northstar Logistics",
            due_label="Today, 2:00 PM",
            priority="high",
            category="Revenue",
            completed=False,
        ),
    ]
    db.add_all(starter_tasks)
    db.commit()
    db.refresh(user)
    return _build_token_response(db, user)


def authenticate_user(db: Session, payload: LoginRequest) -> TokenResponse:
    normalized_email = payload.email.strip().lower()
    user = db.execute(select(User).where(User.email == normalized_email)).scalar_one_or_none()
    if user is None or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is disabled",
        )

    user.last_login_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(user)
    return _build_token_response(db, user)


def refresh_user_tokens(db: Session, refresh_token: str) -> TokenResponse:
    try:
        payload = decode_token(refresh_token, expected_type="refresh")
        user_id = UUID(str(payload["sub"]))
    except (jwt.PyJWTError, KeyError, ValueError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired refresh token",
        )

    user = db.execute(select(User).where(User.id == user_id)).scalar_one_or_none()
    if user is None or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account not found or inactive",
        )
    return _build_token_response(db, user)


def create_business_for_user(
    db: Session,
    user: User,
    payload: BusinessCreateRequest,
) -> Business:
    existing = db.execute(
        select(Business).where(
            Business.owner_id == user.id,
            Business.name == payload.name.strip(),
        )
    ).scalar_one_or_none()
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You already have a business with this name",
        )

    business = Business(
        owner_id=user.id,
        name=payload.name.strip(),
        industry=payload.industry.strip(),
        timezone=payload.timezone.strip(),
        currency=payload.currency.strip().upper(),
    )
    db.add(business)
    db.flush()

    db.add(
        UserPermission(
            user_id=user.id,
            business_id=business.id,
            role="owner",
            can_approve_sensitive_actions=True,
            allowed_agents=["*"],
        )
    )
    db.commit()
    db.refresh(business)
    return business
