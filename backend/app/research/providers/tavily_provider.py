from datetime import datetime, timezone

import httpx

from app.core.config import settings
from app.research.providers.base_search_provider import BaseSearchProvider, SearchProviderError
from app.research.schemas import SearchRequest, SearchResponse
from app.research.source_extractor import extract_and_deduplicate_sources

TAVILY_SEARCH_URL = "https://api.tavily.com/search"


class TavilySearchProvider(BaseSearchProvider):
    name = "tavily"

    def is_available(self) -> bool:
        return bool(settings.tavily_api_key and settings.tavily_api_key.strip())

    async def search(self, request: SearchRequest) -> SearchResponse:
        if not self.is_available():
            raise SearchProviderError(
                "TAVILY_API_KEY is not configured in backend/.env.",
                status_code=503,
                retryable=False,
            )

        capped_max = min(max(1, request.max_results), settings.tavily_max_results)
        payload: dict = {
            "api_key": settings.tavily_api_key.strip(),
            "query": request.query.strip(),
            "search_depth": request.search_depth,
            "max_results": capped_max,
            "topic": request.topic,
            "include_answer": False,
            "include_raw_content": False,
        }
        if request.days is not None:
            payload["days"] = request.days
        if request.include_domains:
            payload["include_domains"] = request.include_domains[:10]
        if request.exclude_domains:
            payload["exclude_domains"] = request.exclude_domains[:10]

        try:
            async with httpx.AsyncClient(timeout=settings.tavily_timeout_seconds) as client:
                resp = await client.post(TAVILY_SEARCH_URL, json=payload)
        except httpx.TimeoutException as exc:
            raise SearchProviderError(
                "Tavily search request timed out.",
                status_code=504,
                retryable=True,
            ) from exc
        except httpx.RequestError as exc:
            raise SearchProviderError(
                f"Tavily network error: {exc}",
                status_code=502,
                retryable=True,
            ) from exc

        if resp.status_code in (401, 403):
            raise SearchProviderError(
                "Tavily API key is invalid or unauthorized.",
                status_code=401,
                retryable=False,
            )
        if resp.status_code == 429:
            raise SearchProviderError(
                "Tavily rate limit exceeded. Please try again shortly.",
                status_code=429,
                retryable=True,
            )
        if resp.status_code >= 400:
            raise SearchProviderError(
                f"Tavily search failed with status {resp.status_code}.",
                status_code=502,
                retryable=resp.status_code >= 500,
            )

        try:
            data = resp.json()
        except ValueError as exc:
            raise SearchProviderError(
                "Tavily returned invalid JSON.",
                status_code=502,
                retryable=False,
            ) from exc

        raw_results = data.get("results") or []
        sources = extract_and_deduplicate_sources(raw_results, max_results=capped_max)
        return SearchResponse(
            query=request.query.strip(),
            category=request.category,
            search_depth=request.search_depth,
            provider=self.name,
            live_search_performed=True,
            total_results=len(sources),
            results=sources,
            retrieved_at=datetime.now(timezone.utc),
            error=None,
        )
