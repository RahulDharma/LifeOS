from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field


class DatabaseHealth(BaseModel):
    status: Literal["connected", "disconnected"]
    engine: str
    detail: str | None = None


class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    service: str
    version: str
    environment: str
    database: DatabaseHealth


class MetricItem(BaseModel):
    id: str
    label: str
    value: str
    delta: str
    note: str = ""
    trend: Literal["up", "down", "neutral"] = "neutral"


class MeetingItem(BaseModel):
    id: str
    title: str
    time_range: str
    participants: list[str]
    location: str
    status: Literal["confirmed", "pending_approval", "conflict"]
    brief: str


TaskPriority = Literal["critical", "high", "normal", "medium", "low"]
ReminderStatus = Literal["pending", "completed", "dismissed"]


class TaskItem(BaseModel):
    id: str
    title: str
    description: str | None = None
    due_label: str
    due_at: str | None = None
    priority: TaskPriority
    category: str
    completed: bool = False
    is_overdue: bool = False
    created_at: str | None = None
    completed_at: str | None = None


class EmailItem(BaseModel):
    id: str
    sender: str
    sender_role: str
    subject: str
    summary: str
    received_at: str
    urgency: Literal["urgent", "important", "normal"]
    requires_reply: bool = True


class FollowUpItem(BaseModel):
    id: str
    customer_name: str
    company: str
    stage: str
    last_contact: str
    next_step: str
    owner_agent: str


class BusinessActivitySummary(BaseModel):
    revenue_mtd: str
    expenses_mtd: str
    net_margin: str
    active_leads: int
    team_focus: str
    highlights: list[str]


class RecommendationItem(BaseModel):
    id: str
    title: str
    rationale: str
    suggested_agent: str
    requires_approval: bool = False
    action_prompt: str


class DashboardOverviewResponse(BaseModel):
    greeting: str
    date_label: str
    business_id: str
    workspace_name: str
    executive_summary: str
    metrics: list[MetricItem]
    meetings: list[MeetingItem]
    tasks: list[TaskItem]
    important_emails: list[EmailItem]
    customer_followups: list[FollowUpItem]
    business_activity: BusinessActivitySummary
    recommendations: list[RecommendationItem]
    suggested_prompts: list[str]


class TaskToggleRequest(BaseModel):
    completed: bool


class TaskCreateRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    priority: TaskPriority = "normal"
    due_label: str = "Today"
    due_at: datetime | None = None
    category: str = Field(default="Executive", max_length=64)


class TaskUpdateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    priority: TaskPriority | None = None
    due_label: str | None = Field(default=None, max_length=64)
    due_at: datetime | None = None
    clear_due_at: bool = False
    category: str | None = Field(default=None, max_length=64)
    completed: bool | None = None


class ReminderItem(BaseModel):
    id: str
    title: str
    remind_at: str
    status: ReminderStatus
    task_id: str | None = None
    is_due: bool = False
    created_at: str | None = None


class ReminderCreateRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=200)
    remind_at: datetime
    task_id: str | None = None


class ReminderUpdateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=200)
    remind_at: datetime | None = None
    status: ReminderStatus | None = None
    task_id: str | None = None


class AssistantMessageRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)


class PlannedStep(BaseModel):
    step: int
    agent: str
    action: str


class ApprovalPreview(BaseModel):
    required: bool
    action_type: str | None = None
    summary: str | None = None


class AssistantMessageResponse(BaseModel):
    reply: str
    detected_intent: str
    routed_agents: list[str]
    plan: list[PlannedStep]
    approval: ApprovalPreview
    mode: str = "phase_2_preview"
