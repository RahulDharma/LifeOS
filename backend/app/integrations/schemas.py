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
