from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, Field


class SuggestedAction(BaseModel):
    action_type: str
    title: str
    description: str
    requires_approval: bool = True
    agent_hint: str = "executive"


class StructuredAIOutput(BaseModel):
    message: str
    intent: str = "general_executive_query"
    confidence: float = Field(default=0.85, ge=0.0, le=1.0)
    requires_clarification: bool = False
    suggested_actions: list[SuggestedAction] = Field(default_factory=list)
    tool_calls: list[dict[str, Any]] = Field(default_factory=list)
    execution_status: Literal["response_only"] = "response_only"


class TokenUsage(BaseModel):
    prompt_tokens: int | None = None
    completion_tokens: int | None = None
    total_tokens: int | None = None


class ProviderGenerationResult(BaseModel):
    raw_text: str
    structured: StructuredAIOutput
    provider: str
    model: str
    usage: TokenUsage | None = None


class AIChatResponse(BaseModel):
    conversation_id: UUID
    message_id: UUID
    provider: str
    model: str
    usage: TokenUsage | None = None
    response: StructuredAIOutput


class AIModelInfo(BaseModel):
    id: str
    provider: str
    label: str
    is_default: bool = False
    supports_streaming: bool = True
    supports_structured_json: bool = True


class AIProviderInfo(BaseModel):
    id: str
    name: str
    available: bool
    is_default: bool
    default_model: str
    status_reason: str | None = None


class ConversationSummary(BaseModel):
    id: UUID
    business_id: UUID
    title: str
    status: str
    created_at: datetime
    updated_at: datetime
    message_count: int = 0


class MessageRecordResponse(BaseModel):
    id: UUID
    conversation_id: UUID
    role: Literal["user", "assistant", "system"]
    content: str
    metadata_json: dict[str, Any] | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


class ConversationDetailResponse(BaseModel):
    conversation: ConversationSummary
    messages: list[MessageRecordResponse]
