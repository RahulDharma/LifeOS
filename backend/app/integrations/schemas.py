from datetime import datetime
from pydantic import BaseModel, Field


class GoogleConnectResponse(BaseModel):
    authorization_url: str
    state: str


class GoogleConnectionStatusResponse(BaseModel):
    provider: str = "gmail"
    connected: bool
    status: str
    account_email: str | None = None
    scopes: list[str] = Field(default_factory=list)
    expires_at: datetime | None = None


class GmailMessageSummary(BaseModel):
    id: str
    thread_id: str
    sender: str
    recipient: str
    subject: str
    date: str
    snippet: str
    unread: bool = False


class GmailMessageListResponse(BaseModel):
    messages: list[GmailMessageSummary]
    next_page_token: str | None = None
    result_size_estimate: int = 0


class GmailMessageDetailResponse(BaseModel):
    id: str
    thread_id: str
    sender: str
    recipient: str
    subject: str
    date: str
    snippet: str
    unread: bool = False
    body_text: str = ""
    body_html: str | None = None
    labels: list[str] = Field(default_factory=list)
    cc: str = ""
    message_id_header: str | None = None
    references_header: str | None = None


class GmailDraftRequest(BaseModel):
    mode: str = Field(default="compose", pattern="^(compose|reply|reply_all|improve|summarize_thread)$")
    instruction: str = Field(default="", max_length=2000)
    tone: str = Field(default="professional", pattern="^(professional|friendly|concise)$")
    to: list[str] = Field(default_factory=list)
    cc: list[str] = Field(default_factory=list)
    bcc: list[str] = Field(default_factory=list)
    subject: str = Field(default="", max_length=300)
    body: str = Field(default="", max_length=20000)
    reply_to_message_id: str | None = None
    provider: str | None = None
    model: str | None = None


class GmailDraftResponse(BaseModel):
    mode: str
    tone: str
    to: list[str] = Field(default_factory=list)
    cc: list[str] = Field(default_factory=list)
    bcc: list[str] = Field(default_factory=list)
    subject: str
    body: str
    thread_id: str | None = None
    in_reply_to: str | None = None
    references: str | None = None
    draft_hash: str
    thread_summary: str | None = None


class GmailSendRequestPayload(BaseModel):
    to: list[str] = Field(min_length=1, max_length=20)
    cc: list[str] = Field(default_factory=list, max_length=20)
    bcc: list[str] = Field(default_factory=list, max_length=20)
    subject: str = Field(min_length=1, max_length=300)
    body: str = Field(min_length=1, max_length=20000)
    thread_id: str | None = None
    in_reply_to: str | None = None
    references: str | None = None


class GmailSendApprovalResponse(BaseModel):
    approval_id: str
    status: str
    draft_hash: str
    to: list[str]
    cc: list[str]
    bcc: list[str]
    subject: str
    body: str
    thread_id: str | None = None
    gmail_message_id: str | None = None
    gmail_thread_id: str | None = None
    detail: str | None = None


class GmailApproveSendPayload(BaseModel):
    to: list[str] | None = None
    cc: list[str] | None = None
    bcc: list[str] | None = None
    subject: str | None = None
    body: str | None = None
    draft_hash: str | None = None


class CalendarAttendee(BaseModel):
    email: str
    display_name: str | None = None
    response_status: str | None = None


class GoogleCalendarEventSummary(BaseModel):
    id: str
    title: str
    start_time: str
    end_time: str
    time_zone: str | None = None
    all_day: bool = False
    location: str = ""
    status: str = "confirmed"
    attendees: list[CalendarAttendee] = Field(default_factory=list)
    has_conflict: bool = False
    meet_link: str | None = None
    conference_status: str | None = None
    conference_id: str | None = None


class CalendarConflictPair(BaseModel):
    event_a_id: str
    event_a_title: str
    event_b_id: str
    event_b_title: str


class CalendarEventListResponse(BaseModel):
    events: list[GoogleCalendarEventSummary]
    conflicts: list[CalendarConflictPair] = Field(default_factory=list)
    conflict_count: int = 0
    next_page_token: str | None = None
    time_zone: str | None = None


class CalendarEventDetailResponse(GoogleCalendarEventSummary):
    description: str = ""
    organizer_email: str | None = None
    html_link: str | None = None
    etag: str | None = None


class CalendarSlotSuggestion(BaseModel):
    start_time: str
    end_time: str
    time_zone: str = "UTC"


class CalendarEventCreatePayload(BaseModel):
    title: str = Field(min_length=1, max_length=300)
    description: str = Field(default="", max_length=5000)
    start_time: str
    end_time: str
    time_zone: str = Field(default="UTC", max_length=80)
    location: str = Field(default="", max_length=300)
    attendees: list[str] = Field(default_factory=list, max_length=30)
    add_meeting_link: bool = False
    reminder_minutes: int | None = Field(default=15, ge=0, le=10080)


class CalendarEventUpdatePayload(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=300)
    description: str | None = Field(default=None, max_length=5000)
    start_time: str | None = None
    end_time: str | None = None
    time_zone: str | None = Field(default=None, max_length=80)
    location: str | None = Field(default=None, max_length=300)
    attendees: list[str] | None = Field(default=None, max_length=30)
    add_meeting_link: bool = False
    send_updates: str = Field(default="all", pattern="^(all|externalOnly|none)$")


class CalendarEventCancelPayload(BaseModel):
    send_updates: str = Field(default="all", pattern="^(all|externalOnly|none)$")
    reason: str = Field(default="", max_length=500)


class CalendarApprovalActionPayload(BaseModel):
    action_hash: str | None = None


class CalendarApprovalResponse(BaseModel):
    approval_id: str
    operation: str
    status: str
    action_hash: str
    event_id: str | None = None
    title: str = ""
    start_time: str | None = None
    end_time: str | None = None
    time_zone: str = "UTC"
    location: str = ""
    attendees: list[str] = Field(default_factory=list)
    conflicts: list[GoogleCalendarEventSummary] = Field(default_factory=list)
    suggested_slots: list[CalendarSlotSuggestion] = Field(default_factory=list)
    google_event_id: str | None = None
    html_link: str | None = None
    meet_link: str | None = None
    conference_status: str | None = None
    conference_id: str | None = None
    add_meeting_link: bool = False
    detail: str | None = None


class CalendarAIScheduleRequest(BaseModel):
    instruction: str = Field(min_length=2, max_length=1500)
    time_zone: str = Field(default="UTC", max_length=80)
    provider: str | None = None
    model: str | None = None


class CalendarAIScheduleResponse(BaseModel):
    operation: str
    summary: str
    proposed_event: CalendarEventCreatePayload | None = None
    target_event_id: str | None = None
    missing_fields: list[str] = Field(default_factory=list)
    conflicts: list[GoogleCalendarEventSummary] = Field(default_factory=list)
    suggested_slots: list[CalendarSlotSuggestion] = Field(default_factory=list)


class ContactCrmMatch(BaseModel):
    customer_id: str
    customer_name: str
    customer_email: str | None = None
    customer_company: str = ""
    customer_stage: str = ""
    match_reason: str = "email"


class GoogleContactSummary(BaseModel):
    resource_name: str
    display_name: str = "(No name)"
    emails: list[str] = Field(default_factory=list)
    phones: list[str] = Field(default_factory=list)
    organization: str = ""
    job_title: str = ""
    photo_url: str | None = None
    is_duplicate: bool = False
    duplicate_reason: str | None = None
    crm_matches: list[ContactCrmMatch] = Field(default_factory=list)


class GoogleContactListResponse(BaseModel):
    contacts: list[GoogleContactSummary]
    next_page_token: str | None = None
    total_people: int = 0
    duplicate_count: int = 0


class GoogleContactDetailResponse(GoogleContactSummary):
    biography: str = ""
    addresses: list[str] = Field(default_factory=list)


class DriveFileSummary(BaseModel):
    id: str
    name: str
    mime_type: str
    is_folder: bool = False
    size_bytes: int | None = None
    modified_time: str | None = None
    web_view_link: str | None = None
    owner_email: str | None = None
    supported_for_analysis: bool = False


class DriveFileListResponse(BaseModel):
    files: list[DriveFileSummary]
    next_page_token: str | None = None


class DriveFileDetailResponse(DriveFileSummary):
    description: str = ""
    parents: list[str] = Field(default_factory=list)
    created_time: str | None = None


class DriveFileContentResponse(BaseModel):
    id: str
    name: str
    mime_type: str
    supported: bool
    extracted_text: str = ""
    char_count: int = 0
    truncated: bool = False
    unsupported_reason: str | None = None
    web_view_link: str | None = None


class DriveAnalyzeRequest(BaseModel):
    question: str | None = Field(default=None, max_length=1000)
    mode: str = Field(default="summary", pattern="^(summary|insights|tasks|qa)$")
    provider: str | None = None
    model: str | None = None


class DriveAnalyzeResponse(BaseModel):
    file_id: str
    file_name: str
    mime_type: str
    mode: str
    answer: str
    key_points: list[str] = Field(default_factory=list)
    action_items: list[str] = Field(default_factory=list)
    source_reference: str
    web_view_link: str | None = None
    provider: str | None = None
    model: str | None = None
