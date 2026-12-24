from datetime import datetime
from typing import Literal
from pydantic import BaseModel, EmailStr, Field

CustomerStatus = Literal["active", "inactive", "archived"]
InteractionChannel = Literal["call", "email", "meeting", "note", "other"]


class CustomerCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=140)
    email: EmailStr | None = None
    phone: str | None = Field(default=None, max_length=40)
    company: str = Field(default="", max_length=140)
    stage: str = Field(default="Lead", min_length=1, max_length=64)
    status: CustomerStatus = "active"
    notes: str | None = Field(default=None, max_length=4000)


class CustomerUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=140)
    email: EmailStr | None = None
    clear_email: bool = False
    phone: str | None = Field(default=None, max_length=40)
    company: str | None = Field(default=None, max_length=140)
    stage: str | None = Field(default=None, min_length=1, max_length=64)
    status: CustomerStatus | None = None
    notes: str | None = Field(default=None, max_length=4000)


class CustomerInteractionCreateRequest(BaseModel):
    channel: InteractionChannel = "note"
    summary: str = Field(..., min_length=2, max_length=4000)
    next_step: str | None = Field(default=None, max_length=255)
    occurred_at: datetime | None = None


class CustomerInteractionResponse(BaseModel):
    id: str
    customer_id: str
    channel: str
    summary: str
    next_step: str | None = None
    occurred_at: str
    created_at: str | None = None


class CustomerSummaryResponse(BaseModel):
    id: str
    name: str
    email: str | None = None
    phone: str | None = None
    company: str
    stage: str
    status: str
    notes: str | None = None
    interaction_count: int = 0
    last_interaction_at: str | None = None
    last_interaction_summary: str | None = None
    next_step: str | None = None
    needs_followup: bool = False
    created_at: str | None = None
    updated_at: str | None = None


class CustomerDetailResponse(CustomerSummaryResponse):
    interactions: list[CustomerInteractionResponse] = []


class CustomerInsightsResponse(BaseModel):
    customer_id: str
    insights_available: bool
    summary: str
    suggested_next_steps: list[str] = []
    is_ai_generated: bool = True
