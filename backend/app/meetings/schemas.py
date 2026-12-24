from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field


class MeetingPrepResponse(BaseModel):
    event_id: str
    title: str
    start_time: str
    end_time: str
    location: str = ""
    meet_link: str | None = None
    participants: list[str] = Field(default_factory=list)
    matched_customers: list[dict] = Field(default_factory=list)
    related_emails: list[dict] = Field(default_factory=list)
    outstanding_tasks: list[dict] = Field(default_factory=list)
    discussion_points: list[str] = Field(default_factory=list)
    questions_to_ask: list[str] = Field(default_factory=list)
    objectives: list[str] = Field(default_factory=list)
    missing_context: list[str] = Field(default_factory=list)
    ai_generated_brief: str = ""


class MeetingActionItem(BaseModel):
    title: str
    description: str = ""
    owner: str | None = None
    due_label: str = "Tomorrow"
    priority: Literal["high", "medium", "low"] = "medium"


class MeetingAnalysisRequest(BaseModel):
    event_id: str | None = None
    meeting_title: str = Field(default="Executive Meeting", min_length=1, max_length=300)
    transcript_text: str = Field(min_length=10, max_length=60000)
    participants: list[str] = Field(default_factory=list)
    provider: str | None = None
    model: str | None = None


class MeetingAnalysisResponse(BaseModel):
    analysis_id: str
    event_id: str | None = None
    meeting_title: str
    summary: str
    discussion_points: list[str] = Field(default_factory=list)
    decisions: list[str] = Field(default_factory=list)
    action_items: list[MeetingActionItem] = Field(default_factory=list)
    unresolved_questions: list[str] = Field(default_factory=list)
    risks_and_blockers: list[str] = Field(default_factory=list)
    next_steps: list[str] = Field(default_factory=list)
    missing_info: list[str] = Field(default_factory=list)
    created_at: datetime
    provider: str | None = None
    model: str | None = None


class MeetingHistoryItem(BaseModel):
    analysis_id: str
    meeting_title: str
    summary: str
    decision_count: int = 0
    action_item_count: int = 0
    created_at: datetime


class MeetingTaskCreateRequest(BaseModel):
    analysis_id: str | None = None
    event_id: str | None = None
    meeting_title: str = Field(default="Meeting", max_length=300)
    title: str = Field(min_length=1, max_length=200)
    description: str = Field(default="", max_length=2000)
    owner: str | None = None
    due_label: str = Field(default="Tomorrow", max_length=64)
    priority: Literal["high", "medium", "low"] = "medium"
    customer_id: UUID | None = None


class MeetingTaskCreateResponse(BaseModel):
    task_id: str
    title: str
    priority: str
    due_label: str
    created: bool = True


class MeetingFollowupDraftRequest(BaseModel):
    to: list[str] = Field(default_factory=list)
    meeting_title: str = Field(min_length=1, max_length=300)
    summary: str = Field(default="", max_length=8000)
    decisions: list[str] = Field(default_factory=list)
    action_items: list[str] = Field(default_factory=list)
    unresolved_questions: list[str] = Field(default_factory=list)
    next_meeting_recommendation: str = Field(default="", max_length=500)
    tone: Literal["professional", "friendly", "concise"] = "professional"
    instruction: str = Field(default="Draft a clear meeting follow-up email.", max_length=1000)
