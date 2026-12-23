import asyncio
from typing import AsyncIterator

from google import genai
from google.genai import errors as genai_errors
from google.genai import types

from pydantic import BaseModel, Field

from app.ai.config import GEMINI_MODELS, get_default_model_for_provider
from app.ai.providers.base import AIProviderError, BaseAIProvider, parse_structured_ai_output
from app.ai.schemas.ai_request import AIProviderGenerateRequest
from app.ai.schemas.ai_response import (
    AIModelInfo,
    ProviderGenerationResult,
    SuggestedAction,
    TokenUsage,
)
from app.core.config import settings


class _GeminiResponseSchema(BaseModel):
    """Gemini-compatible JSON schema (avoids untyped dict/additionalProperties)."""

    message: str
    intent: str
    confidence: float = Field(default=0.85, ge=0.0, le=1.0)
    requires_clarification: bool = False
    suggested_actions: list[SuggestedAction] = Field(default_factory=list)


class GeminiProvider(BaseAIProvider):
    name = "gemini"
    display_name = "Google Gemini"

    def is_available(self) -> bool:
        return bool(settings.gemini_api_key.strip())

    def availability_reason(self) -> str | None:
        if not self.is_available():
            return "GEMINI_API_KEY is not configured in backend environment"
        return None

    def list_models(self) -> list[AIModelInfo]:
        default_model = get_default_model_for_provider(self.name)
        models = [
            AIModelInfo(
                id=entry.id,
                provider=self.name,
                label=entry.label,
                is_default=(entry.id == default_model),
                supports_streaming=entry.supports_streaming,
                supports_structured_json=entry.supports_structured_json,
            )
            for entry in GEMINI_MODELS
        ]
        if not any(m.id == default_model for m in models):
            models.insert(
                0,
                AIModelInfo(
                    id=default_model,
                    provider=self.name,
                    label=f"{default_model} (Configured)",
                    is_default=True,
                ),
            )
        return models

    def _build_client(self) -> genai.Client:
        if not self.is_available():
            raise AIProviderError(
                provider=self.name,
                code="missing_api_key",
                status_code=503,
                message="Gemini API key is not configured on the server.",
            )
        return genai.Client(api_key=settings.gemini_api_key.strip())

    def _build_contents(self, request: AIProviderGenerateRequest) -> list[types.Content]:
        contents: list[types.Content] = []
        for msg in request.messages:
            role = "model" if msg.role == "assistant" else "user"
            contents.append(
                types.Content(
                    role=role,
                    parts=[types.Part.from_text(text=msg.content)],
                )
            )
        return contents

    def _build_config(self, request: AIProviderGenerateRequest) -> types.GenerateContentConfig:
        kwargs: dict = {
            "system_instruction": request.system_instruction,
            "temperature": request.temperature,
            "max_output_tokens": request.max_tokens,
        }
        if request.structured_output:
            kwargs["response_mime_type"] = "application/json"
            kwargs["response_schema"] = _GeminiResponseSchema
        return types.GenerateContentConfig(**kwargs)

    def _normalize_sdk_error(self, exc: Exception) -> AIProviderError:
        if isinstance(exc, asyncio.TimeoutError):
            return AIProviderError(
                provider=self.name,
                code="timeout",
                status_code=504,
                retryable=True,
                message="Gemini request timed out. Please try again.",
            )
        if isinstance(exc, genai_errors.APIError):
            code = getattr(exc, "code", 502) or 502
            if code in (401, 403):
                return AIProviderError(
                    provider=self.name,
                    code="invalid_api_key",
                    status_code=401,
                    retryable=False,
                    message="Gemini API key was rejected by Google AI.",
                )
            if code == 429:
                return AIProviderError(
                    provider=self.name,
                    code="rate_limited",
                    status_code=429,
                    retryable=True,
                    message="Gemini rate limit reached. Please retry shortly.",
                )
            if code in (500, 502, 503, 504):
                return AIProviderError(
                    provider=self.name,
                    code="upstream_unavailable",
                    status_code=503,
                    retryable=True,
                    message="Gemini service is temporarily unavailable.",
                )
            return AIProviderError(
                provider=self.name,
                code="provider_api_error",
                status_code=502,
                retryable=False,
                message=f"Gemini API error (HTTP {code}).",
            )
        return AIProviderError(
            provider=self.name,
            code="provider_error",
            status_code=502,
            retryable=False,
            message="Unexpected error while calling Gemini.",
        )

    async def generate(self, request: AIProviderGenerateRequest) -> ProviderGenerationResult:
        client = self._build_client()
        contents = self._build_contents(request)
        config = self._build_config(request)

        last_error: AIProviderError | None = None
        attempts = max(1, settings.ai_max_retries + 1)

        for attempt in range(attempts):
            try:
                response = await asyncio.wait_for(
                    client.aio.models.generate_content(
                        model=request.model,
                        contents=contents,
                        config=config,
                    ),
                    timeout=settings.ai_request_timeout_seconds,
                )
                raw_text = response.text or ""
                structured = parse_structured_ai_output(raw_text)

                usage: TokenUsage | None = None
                if getattr(response, "usage_metadata", None) is not None:
                    meta = response.usage_metadata
                    usage = TokenUsage(
                        prompt_tokens=getattr(meta, "prompt_token_count", None),
                        completion_tokens=getattr(meta, "candidates_token_count", None),
                        total_tokens=getattr(meta, "total_token_count", None),
                    )

                return ProviderGenerationResult(
                    raw_text=raw_text,
                    structured=structured,
                    provider=self.name,
                    model=request.model,
                    usage=usage,
                )
            except Exception as exc:
                normalized = self._normalize_sdk_error(exc)
                last_error = normalized
                if normalized.retryable and attempt < attempts - 1:
                    await asyncio.sleep(0.8 * (attempt + 1))
                    continue
                raise normalized

        assert last_error is not None
        raise last_error

    async def stream(self, request: AIProviderGenerateRequest) -> AsyncIterator[str]:
        client = self._build_client()
        contents = self._build_contents(request)
        # Stream natural text rather than raw JSON tokens for clean UX
        config = types.GenerateContentConfig(
            system_instruction=request.system_instruction,
            temperature=request.temperature,
            max_output_tokens=request.max_tokens,
        )
        try:
            stream_iter = await asyncio.wait_for(
                client.aio.models.generate_content_stream(
                    model=request.model,
                    contents=contents,
                    config=config,
                ),
                timeout=settings.ai_request_timeout_seconds,
            )
            async for chunk in stream_iter:
                text = getattr(chunk, "text", None)
                if text:
                    yield text
        except Exception as exc:
            raise self._normalize_sdk_error(exc)
