from dataclasses import dataclass

from app.core.config import settings


@dataclass(frozen=True)
class ModelCatalogEntry:
    id: str
    provider: str
    label: str
    supports_streaming: bool = True
    supports_structured_json: bool = True


GEMINI_MODELS: tuple[ModelCatalogEntry, ...] = (
    ModelCatalogEntry(id="gemini-2.5-flash", provider="gemini", label="Gemini 2.5 Flash"),
    ModelCatalogEntry(id="gemini-2.5-pro", provider="gemini", label="Gemini 2.5 Pro"),
    ModelCatalogEntry(id="gemini-2.0-flash", provider="gemini", label="Gemini 2.0 Flash"),
)

OPENROUTER_MODELS: tuple[ModelCatalogEntry, ...] = (
    ModelCatalogEntry(id="openai/gpt-4o-mini", provider="openrouter", label="GPT-4o Mini (OpenRouter)"),
    ModelCatalogEntry(id="anthropic/claude-3.5-sonnet", provider="openrouter", label="Claude 3.5 Sonnet (OpenRouter)"),
    ModelCatalogEntry(id="google/gemini-2.5-flash", provider="openrouter", label="Gemini 2.5 Flash (OpenRouter)"),
    ModelCatalogEntry(id="meta-llama/llama-3.3-70b-instruct", provider="openrouter", label="Llama 3.3 70B (OpenRouter)"),
)


def get_default_provider() -> str:
    provider = settings.default_ai_provider.strip().lower()
    return provider if provider in ("gemini", "openrouter") else "gemini"


def get_default_model_for_provider(provider: str) -> str:
    if provider == "gemini":
        return settings.gemini_model.strip() or "gemini-2.5-flash"
    if provider == "openrouter":
        return settings.openrouter_model.strip() or "openai/gpt-4o-mini"
    raise ValueError(f"Unsupported AI provider: {provider}")
