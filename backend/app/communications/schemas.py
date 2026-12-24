from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

CommunicationSource = Literal["gmail", "crm", "calendar_context"]
CommunicationPriority = Literal["critical", "high", "normal", "low"]
RecordType = Literal["message", "interaction", "meeting_context"]


class CustomerAssociation(BaseModel):
    customer_id: str
    name: str
    email: str | None = None
    company: str = ""
    stage: str = ""


class UnifiedCommunicationItem(BaseModel):
    id: str
    source: CommunicationSource
    record_type: RecordType
    source_record_id: str
    thread_id: str | None = None
    thread_count: int = 1
    sender: str
    recipient: str = ""
    title: str
    preview: str = ""
    timestamp: datetime
    unread: bool = False
    priority: CommunicationPriority = "normal"
    priority_reason: str = ""
    ai_classified: bool = False
    needs_reply: bool = False
    waiting_duration: str | None = None
    followup_recommended: bool = False
    recommended_followup_date: str | None = None
    followup_date_is_ai_recommendation: bool = True
    overdue_followup: bool = False
    customer: CustomerAssociation | None = None
    metadata: dict = Field(default_factory=dict)


class UnifiedCommunicationDetail(UnifiedCommunicationItem):
    body_text: str = ""
    body_html: str | None = None
    labels: list[str] = Field(default_factory=list)


class SourceStatusInfo(BaseModel):
    connected: bool
    status: str
    account_email: str | None = None
    error: str | None = None


class CommunicationListResponse(BaseModel):
    items: list[UnifiedCommunicationItem]
    total: int
    page: int
    page_size: int
    has_more: bool
    sources_status: dict[str, SourceStatusInfo] = Field(default_factory=dict)
    partial_errors: list[str] = Field(default_factory=list)


class CommunicationSummaryResponse(BaseModel):
    total_count: int
    unread_count: int
    by_source: dict[str, int] = Field(default_factory=dict)
    by_priority: dict[str, int] = Field(default_factory=dict)
    sources_status: dict[str, SourceStatusInfo] = Field(default_factory=dict)
    partial_errors: list[str] = Field(default_factory=list)


class SuggestedCommunicationAction(BaseModel):
    action_type: Literal[
        "reply",
        "schedule_meeting",
        "follow_up",
        "create_crm_interaction",
        "create_task",
        "mark_for_review",
    ]
    label: str
    reason: str = ""
    requires_approval: bool = True


class CommunicationAnalyzeResponse(BaseModel):
    communication_id: str
    source: CommunicationSource
    priority: CommunicationPriority
    summary: str
    decisions: list[str] = Field(default_factory=list)
    requests: list[str] = Field(default_factory=list)
    pending_responses: list[str] = Field(default_factory=list)
    deadlines: list[str] = Field(default_factory=list)
    suggested_actions: list[SuggestedCommunicationAction] = Field(default_factory=list)
    ai_generated: bool = True
    provider: str | None = None
    model: str | None = None


class CommunicationBriefingResponse(BaseModel):
    generated_at: datetime
    critical_emails: list[UnifiedCommunicationItem] = Field(default_factory=list)
    high_priority_emails: list[UnifiedCommunicationItem] = Field(default_factory=list)
    unanswered_customer_emails: list[UnifiedCommunicationItem] = Field(default_factory=list)
    important_messages: list[UnifiedCommunicationItem] = Field(default_factory=list)
    messages_requiring_replies: list[UnifiedCommunicationItem] = Field(default_factory=list)
    pending_customer_followups: list[UnifiedCommunicationItem] = Field(default_factory=list)
    overdue_followups: list[UnifiedCommunicationItem] = Field(default_factory=list)
    upcoming_meeting_context: list[UnifiedCommunicationItem] = Field(default_factory=list)
    recommended_actions: list[str] = Field(default_factory=list)
    ai_generated_summary: str = ""
    sources_status: dict[str, SourceStatusInfo] = Field(default_factory=dict)
    partial_errors: list[str] = Field(default_factory=list)


class CommunicationTaskCreateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    due_label: str = Field(default="Tomorrow", max_length=64)
    due_at: datetime | None = None
    priority: Literal["high", "medium", "low"] = "medium"


class CommunicationTaskResponse(BaseModel):
    task_id: str
    title: str
    priority: str
    due_label: str
    customer_id: str | None = None
    communication_id: str
    created: bool = True


class CommunicationReminderCreateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    remind_at: datetime | None = None
    task_id: str | None = None


class CommunicationReminderResponse(BaseModel):
    reminder_id: str
    title: str
    remind_at: datetime
    status: str
    communication_id: str


class CommunicationFollowupDraftRequest(BaseModel):
    tone: Literal["professional", "friendly", "concise"] = "professional"
    instruction: str = Field(default="Draft a clear, polite follow-up.", max_length=1500)
    body: str = Field(default="", max_length=20000)
    mode: Literal["reply", "compose", "improve"] = "reply"
