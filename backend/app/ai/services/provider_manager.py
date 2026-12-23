from app.ai.config import get_default_model_for_provider, get_default_provider
from app.ai.providers.base import AIProviderError, BaseAIProvider
from app.ai.providers.gemini_provider import GeminiProvider
from app.ai.providers.openrouter_provider import OpenRouterProvider
from app.ai.schemas.ai_response import AIModelInfo, AIProviderInfo


class ProviderManager:
    """Registry and resolver for configured AI providers."""

    def __init__(self) -> None:
        self._providers: dict[str, BaseAIProvider] = {}
        self.register(GeminiProvider())
        self.register(OpenRouterProvider())

    def register(self, provider: BaseAIProvider) -> None:
        self._providers[provider.name] = provider

    def get_provider(self, name: str) -> BaseAIProvider:
        key = name.strip().lower()
        provider = self._providers.get(key)
        if provider is None:
            raise AIProviderError(
                provider=key,
                code="unknown_provider",
                status_code=400,
                message=f"Unsupported AI provider '{name}'. Available: {', '.join(self._providers.keys())}.",
            )
        return provider

    def resolve_provider_and_model(
        self,
        provider_name: str | None = None,
        model_name: str | None = None,
    ) -> tuple[BaseAIProvider, str]:
        selected_name = (provider_name or get_default_provider()).strip().lower()
        provider = self.get_provider(selected_name)
        if not provider.is_available():
            raise AIProviderError(
                provider=provider.name,
                code="provider_unavailable",
                status_code=503,
                message=provider.availability_reason() or f"Provider '{provider.name}' is unavailable.",
            )
        model = (model_name or get_default_model_for_provider(provider.name)).strip()
        return provider, model

    def list_providers(self) -> list[AIProviderInfo]:
        default_provider = get_default_provider()
        return [
            AIProviderInfo(
                id=p.name,
                name=p.display_name,
                available=p.is_available(),
                is_default=(p.name == default_provider),
                default_model=get_default_model_for_provider(p.name),
                status_reason=p.availability_reason(),
            )
            for p in self._providers.values()
        ]

    def list_models(self, provider_name: str | None = None) -> list[AIModelInfo]:
        if provider_name:
            return self.get_provider(provider_name).list_models()
        models: list[AIModelInfo] = []
        for provider in self._providers.values():
            models.extend(provider.list_models())
        return models


provider_manager = ProviderManager()
