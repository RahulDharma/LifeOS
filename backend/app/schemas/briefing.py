from typing import Literal
from pydantic import BaseModel, Field

BriefingLength = Literal["concise", "detailed"]
BriefingSectionTarget = Literal["tasks", "inbox", "calendar", "customers", "bi", "integrations"]


class BriefingPreferences(BaseModel):
    auto_play_on_login: bool = False
    voice_name: str | None = Field(default=None, max_length=160)
    speech_rate: float = Field(default=1.0, ge=0.5, le=2.0)
    briefing_length: BriefingLength = "concise"


class BriefingPriorityItem(BaseModel):
    rank: int
    category: str
    title: str
    detail: str
    target_section: BriefingSectionTarget


class BriefingCounts(BaseModel):
    pending_tasks: int = 0
    overdue_tasks: int = 0
    unread_emails: int = 0
    upcoming_meetings: int = 0
    customer_followups: int = 0
    due_reminders: int = 0
    upcoming_reminders: int = 0


class BriefingIntegrationStatus(BaseModel):
    gmail_connected: bool = False
    calendar_connected: bool = False


class ExecutiveBriefingResponse(BaseModel):
    greeting: str
    date_label: str
    business_id: str
    workspace_name: str
    briefing_length: BriefingLength
    spoken_script: str
    summary_points: list[str]
    priorities: list[BriefingPriorityItem]
    counts: BriefingCounts
    integrations: BriefingIntegrationStatus
    financial_note: str | None = None
