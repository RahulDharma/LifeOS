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


class TaskItem(BaseModel):
    id: str
    title: str
    due_label: str
    priority: Literal["high", "medium", "low"]
    category: str
    completed: bool = False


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
    title: str = Field(..., min_length=2, max_length=160)
    priority: Literal["high", "medium", "low"] = "medium"
    due_label: str = "Today"
    category: str = "Executive"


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
