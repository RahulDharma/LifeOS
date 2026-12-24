from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field


class WorkflowTemplateInfo(BaseModel):
    id: str
    name: str
    description: str
    agents: list[str]
    execution_mode: Literal["sequential", "parallel"] = "sequential"
    default_prompt: str


class AutomationRunRequest(BaseModel):
    instruction: str = Field(min_length=2, max_length=3000)
    template_id: str | None = None
    execution_mode: Literal["sequential", "parallel"] = "sequential"
    conversation_id: UUID | None = None
    provider: str | None = None
    model: str | None = None


class AutomationApprovalDecisionRequest(BaseModel):
    action_hash: str | None = None


class AutomationApprovalDecisionResponse(BaseModel):
    approval_id: str
    action_type: str
    status: str
    detail: str
    decided_at: datetime | None = None
