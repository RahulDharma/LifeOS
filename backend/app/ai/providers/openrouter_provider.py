import asyncio
import json
from typing import AsyncIterator

import httpx

from app.ai.config import OPENROUTER_MODELS, get_default_model_for_provider
from app.ai.providers.base import AIProviderError, BaseAIProvider, parse_structured_ai_output
from app.ai.schemas.ai_request import AIProviderGenerateRequest
from app.ai.schemas.ai_response import (
    AIModelInfo,
    ProviderGenerationResult,
    TokenUsage,
)
from app.core.config import settings

OPENROUTER_CHAT_URL = "https://openrouter.ai/api/v1/chat/completions"


class OpenRouterProvider(BaseAIProvider):
    name = "openrouter"
    display_name = "OpenRouter"

    def is_available(self) -> bool:
        return bool(settings.openrouter_api_key.strip())

    def availability_reason(self) -> str | None:
        if not self.is_available():
            return "OPENROUTER_API_KEY is not configured in backend environment"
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
            for entry in OPENROUTER_MODELS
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

    def _headers(self) -> dict[str, str]:
        if not self.is_available():
            raise AIProviderError(
                provider=self.name,
                code="missing_api_key",
                status_code=503,
                message="OpenRouter API key is not configured on the server.",
            )
        return {
            "Authorization": f"Bearer {settings.openrouter_api_key.strip()}",
            "Content-Type": "application/json",
            "HTTP-Referer": "http://localhost:5173",
            "X-Title": "LifeOS",
        }

    def _build_payload(self, request: AIProviderGenerateRequest, stream: bool) -> dict:
        messages = [{"role": "system", "content": request.system_instruction}]
        for msg in request.messages:
            messages.append({"role": msg.role, "content": msg.content})

        payload: dict = {
            "model": request.model,
            "messages": messages,
            "temperature": request.temperature,
            "max_tokens": request.max_tokens,
            "stream": stream,
        }
        if request.structured_output and not stream:
            payload["response_format"] = {"type": "json_object"}
        return payload

    def _normalize_http_error(self, status_code: int) -> AIProviderError:
        if status_code in (401, 403):
            return AIProviderError(
                provider=self.name,
                code="invalid_api_key",
                status_code=401,
                retryable=False,
                message="OpenRouter API key was rejected.",
            )
        if status_code == 429:
            return AIProviderError(
                provider=self.name,
                code="rate_limited",
                status_code=429,
                retryable=True,
                message="OpenRouter rate limit reached. Please retry shortly.",
            )
        if status_code in (500, 502, 503, 504):
            return AIProviderError(
                provider=self.name,
                code="upstream_unavailable",
                status_code=503,
                retryable=True,
                message="OpenRouter service is temporarily unavailable.",
            )
        return AIProviderError(
            provider=self.name,
            code="provider_api_error",
            status_code=502,
            retryable=False,
            message=f"OpenRouter API error (HTTP {status_code}).",
        )

    async def generate(self, request: AIProviderGenerateRequest) -> ProviderGenerationResult:
        headers = self._headers()
        payload = self._build_payload(request, stream=False)

        attempts = max(1, settings.ai_max_retries + 1)
        last_error: AIProviderError | None = None

        async with httpx.AsyncClient(timeout=settings.ai_request_timeout_seconds) as client:
            for attempt in range(attempts):
                try:
                    resp = await client.post(OPENROUTER_CHAT_URL, headers=headers, json=payload)
                    if resp.status_code >= 400:
                        err = self._normalize_http_error(resp.status_code)
                        if err.retryable and attempt < attempts - 1:
                            await asyncio.sleep(0.8 * (attempt + 1))
                            continue
                        raise err

                    data = resp.json()
                    raw_text = (
                        data.get("choices", [{}])[0]
                        .get("message", {})
                        .get("content", "")
                    ) or ""
                    structured = parse_structured_ai_output(raw_text)

                    usage_data = data.get("usage") or {}
                    usage = (
                        TokenUsage(
                            prompt_tokens=usage_data.get("prompt_tokens"),
                            completion_tokens=usage_data.get("completion_tokens"),
                            total_tokens=usage_data.get("total_tokens"),
                        )
                        if usage_data
                        else None
                    )

                    return ProviderGenerationResult(
                        raw_text=raw_text,
                        structured=structured,
                        provider=self.name,
                        model=request.model,
                        usage=usage,
                    )
                except AIProviderError:
                    raise
                except httpx.TimeoutException:
                    last_error = AIProviderError(
                        provider=self.name,
                        code="timeout",
                        status_code=504,
                        retryable=True,
                        message="OpenRouter request timed out. Please try again.",
                    )
                    if attempt < attempts - 1:
                        await asyncio.sleep(0.8 * (attempt + 1))
                        continue
                    raise last_error
                except httpx.HTTPError:
                    raise AIProviderError(
                        provider=self.name,
                        code="network_error",
                        status_code=502,
                        retryable=False,
                        message="Network error while communicating with OpenRouter.",
                    )

        assert last_error is not None
        raise last_error

    async def stream(self, request: AIProviderGenerateRequest) -> AsyncIterator[str]:
        headers = self._headers()
        payload = self._build_payload(request, stream=True)

        async with httpx.AsyncClient(timeout=settings.ai_request_timeout_seconds) as client:
            try:
                async with client.stream("POST", OPENROUTER_CHAT_URL, headers=headers, json=payload) as resp:
                    if resp.status_code >= 400:
                        raise self._normalize_http_error(resp.status_code)

                    async for line in resp.aiter_lines():
                        if not line or not line.startswith("data: "):
                            continue
                        chunk_str = line[6:].strip()
                        if chunk_str == "[DONE]":
                            break
                        try:
                            chunk_json = json.loads(chunk_str)
                            delta = (
                                chunk_json.get("choices", [{}])[0]
                                .get("delta", {})
                                .get("content")
                            )
                            if delta:
                                yield delta
                        except json.JSONDecodeError:
                            continue
            except AIProviderError:
                raise
            except httpx.TimeoutException:
                raise AIProviderError(
                    provider=self.name,
                    code="timeout",
                    status_code=504,
                    retryable=True,
                    message="OpenRouter streaming request timed out.",
                )
            except httpx.HTTPError:
                raise AIProviderError(
                    provider=self.name,
                    code="network_error",
                    status_code=502,
                    retryable=False,
                    message="Network error while streaming from OpenRouter.",
                )
