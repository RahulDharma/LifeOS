from uuid import UUID

import jwt
from fastapi import Depends, HTTPException, Query, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import decode_token
from app.db.session import get_db
from app.models.user import Business, User, UserPermission

bearer_scheme = HTTPBearer(auto_error=False)


def require_access_payload(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> UUID:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        payload = decode_token(credentials.credentials, expected_type="access")
        return UUID(str(payload["sub"]))
    except (jwt.PyJWTError, KeyError, ValueError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired access token",
            headers={"WWW-Authenticate": "Bearer"},
        )


def get_current_user(
    user_id: UUID = Depends(require_access_payload),
    db: Session = Depends(get_db),
) -> User:
    user = db.execute(select(User).where(User.id == user_id)).scalar_one_or_none()
    if user is None or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account not found or inactive",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user


def get_authorized_business(
    business_id: UUID | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Business:
    """Resolve and verify that the authenticated user owns or has permission for the business."""
    if business_id is not None:
        business = db.execute(
            select(Business).where(Business.id == business_id, Business.is_active.is_(True))
        ).scalar_one_or_none()
        if business is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Business not found")

        if business.owner_id == current_user.id:
            return business

        permission = db.execute(
            select(UserPermission).where(
                UserPermission.business_id == business.id,
                UserPermission.user_id == current_user.id,
            )
        ).scalar_one_or_none()
        if permission is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have access to this business",
            )
        return business

    owned = db.execute(
        select(Business)
        .where(Business.owner_id == current_user.id, Business.is_active.is_(True))
        .order_by(Business.created_at.asc())
    ).scalars().first()
    if owned is not None:
        return owned

    permitted = db.execute(
        select(Business)
        .join(UserPermission, UserPermission.business_id == Business.id)
        .where(UserPermission.user_id == current_user.id, Business.is_active.is_(True))
        .order_by(Business.created_at.asc())
    ).scalars().first()
    if permitted is not None:
        return permitted

    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail="No active business found for this account",
    )
