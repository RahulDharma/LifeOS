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
    important_messages: list[UnifiedCommunicationItem] = Field(default_factory=list)
    messages_requiring_replies: list[UnifiedCommunicationItem] = Field(default_factory=list)
    pending_customer_followups: list[UnifiedCommunicationItem] = Field(default_factory=list)
    upcoming_meeting_context: list[UnifiedCommunicationItem] = Field(default_factory=list)
    recommended_actions: list[str] = Field(default_factory=list)
    ai_generated_summary: str = ""
    sources_status: dict[str, SourceStatusInfo] = Field(default_factory=dict)
    partial_errors: list[str] = Field(default_factory=list)
