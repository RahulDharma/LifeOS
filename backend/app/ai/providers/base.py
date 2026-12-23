import json
import re
from abc import ABC, abstractmethod
from typing import AsyncIterator

from pydantic import ValidationError

from app.ai.schemas.ai_request import AIProviderGenerateRequest
from app.ai.schemas.ai_response import (
    AIModelInfo,
    ProviderGenerationResult,
    StructuredAIOutput,
)


class AIProviderError(Exception):
    """Normalized exception raised by AI providers."""

    def __init__(
        self,
        *,
        provider: str,
        message: str,
        code: str = "provider_error",
        status_code: int = 502,
        retryable: bool = False,
    ) -> None:
        super().__init__(message)
        self.provider = provider
        self.message = message
        self.code = code
        self.status_code = status_code
        self.retryable = retryable


def parse_structured_ai_output(raw_text: str) -> StructuredAIOutput:
    """Validate model output against StructuredAIOutput without trusting arbitrary JSON."""
    cleaned = raw_text.strip()
    fence_match = re.match(r"^```(?:json)?\s*([\s\S]*?)\s*```$", cleaned, flags=re.IGNORECASE)
    if fence_match:
        cleaned = fence_match.group(1).strip()

    try:
        parsed = json.loads(cleaned)
        if isinstance(parsed, dict):
            # Enforce Phase 3 safety: no autonomous tool calls or execution yet
            parsed["tool_calls"] = []
            parsed["execution_status"] = "response_only"
            return StructuredAIOutput.model_validate(parsed)
    except (json.JSONDecodeError, ValidationError):
        pass

    return StructuredAIOutput(
        message=raw_text.strip() or "I could not generate a structured response.",
        intent="general_executive_query",
        confidence=0.6,
        requires_clarification=False,
        suggested_actions=[],
        tool_calls=[],
        execution_status="response_only",
    )


class BaseAIProvider(ABC):
    name: str
    display_name: str

    @abstractmethod
    def is_available(self) -> bool:
        """Return True if the provider has valid configuration to accept requests."""

    @abstractmethod
    def availability_reason(self) -> str | None:
        """Return a safe, human-readable reason if unavailable (never include secrets)."""

    @abstractmethod
    def list_models(self) -> list[AIModelInfo]:
        """Return supported models for this provider."""

    @abstractmethod
    async def generate(self, request: AIProviderGenerateRequest) -> ProviderGenerationResult:
        """Generate a normalized structured response."""

    @abstractmethod
    async def stream(self, request: AIProviderGenerateRequest) -> AsyncIterator[str]:
        """Stream text chunks from the provider."""
        yield ""  # pragma: no cover
