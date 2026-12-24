from datetime import datetime
from decimal import Decimal
from typing import Literal
from pydantic import BaseModel, Field, field_validator

ActivityType = Literal["revenue", "expense", "operation"]


class BusinessActivityCreateRequest(BaseModel):
    activity_type: ActivityType
    title: str = Field(..., min_length=2, max_length=200)
    amount: Decimal = Field(..., gt=0, max_digits=12, decimal_places=2)
    currency: str = Field(default="USD", min_length=3, max_length=3)
    category: str = Field(default="General", min_length=1, max_length=64)
    notes: str | None = Field(default=None, max_length=2000)
    recorded_at: datetime | None = None

    @field_validator("currency")
    @classmethod
    def validate_currency(cls, v: str) -> str:
        clean = v.strip().upper()
        if len(clean) != 3 or not clean.isalpha():
            raise ValueError("Currency must be a 3-letter ISO code (e.g. USD, INR, EUR)")
        return clean


class BusinessActivityUpdateRequest(BaseModel):
    activity_type: ActivityType | None = None
    title: str | None = Field(default=None, min_length=2, max_length=200)
    amount: Decimal | None = Field(default=None, gt=0, max_digits=12, decimal_places=2)
    currency: str | None = Field(default=None, min_length=3, max_length=3)
    category: str | None = Field(default=None, min_length=1, max_length=64)
    notes: str | None = Field(default=None, max_length=2000)
    recorded_at: datetime | None = None

    @field_validator("currency")
    @classmethod
    def validate_currency(cls, v: str | None) -> str | None:
        if v is None:
            return None
        clean = v.strip().upper()
        if len(clean) != 3 or not clean.isalpha():
            raise ValueError("Currency must be a 3-letter ISO code (e.g. USD, INR, EUR)")
        return clean


class BusinessActivityResponse(BaseModel):
    id: str
    activity_type: str
    title: str
    amount: float
    currency: str
    category: str
    notes: str | None = None
    recorded_at: str
    created_at: str | None = None


class MonthlyBreakdownItem(BaseModel):
    month: str
    revenue: float
    expenses: float
    net: float


class CategoryBreakdownItem(BaseModel):
    category: str
    activity_type: str
    total: float
    count: int


class BusinessSummaryResponse(BaseModel):
    currency: str
    activity_count: int
    has_data: bool
    total_revenue: float
    total_expenses: float
    net_balance: float
    current_month_revenue: float
    current_month_expenses: float
    previous_month_revenue: float
    previous_month_expenses: float
    has_prior_month_data: bool
    monthly_breakdown: list[MonthlyBreakdownItem] = []
    category_breakdown: list[CategoryBreakdownItem] = []
    recent_activities: list[BusinessActivityResponse] = []
    insufficient_data_note: str | None = None


class BIAnalyzeRequest(BaseModel):
    question: str = Field(..., min_length=2, max_length=1000)
    start_date: datetime | None = None
    end_date: datetime | None = None


class BIAnalyzeResponse(BaseModel):
    calculated_facts: dict
    ai_interpretation: str
    is_ai_generated: bool = True
