from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field


class AIMessageItem(BaseModel):
    role: Literal["user", "assistant", "system"]
    content: str = Field(..., min_length=1)


class AIProviderGenerateRequest(BaseModel):
    messages: list[AIMessageItem]
    system_instruction: str
    model: str
    temperature: float = 0.3
    max_tokens: int = 1200
    structured_output: bool = True


class AIChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=4000)
    conversation_id: UUID | None = None
    provider: str | None = None
    model: str | None = None
    stream: bool = False
