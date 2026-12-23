from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field


class RegisterRequest(BaseModel):
    email: EmailStr
    full_name: str = Field(..., min_length=2, max_length=120)
    password: str = Field(..., min_length=8, max_length=128)
    business_name: str = Field(default="My Executive Workspace", min_length=2, max_length=140)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)


class RefreshRequest(BaseModel):
    refresh_token: str = Field(..., min_length=10)


class BusinessCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=140)
    industry: str = Field(default="General", max_length=100)
    timezone: str = Field(default="UTC", max_length=64)
    currency: str = Field(default="USD", max_length=8)


class BusinessResponse(BaseModel):
    id: UUID
    owner_id: UUID
    name: str
    industry: str
    timezone: str
    currency: str
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class UserResponse(BaseModel):
    id: UUID
    email: EmailStr
    full_name: str
    is_active: bool
    last_login_at: datetime | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


class AuthMeResponse(BaseModel):
    user: UserResponse
    businesses: list[BusinessResponse]


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in_minutes: int
    user: UserResponse
    businesses: list[BusinessResponse]
