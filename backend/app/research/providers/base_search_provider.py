from abc import ABC, abstractmethod

from app.research.schemas import SearchRequest, SearchResponse


class SearchProviderError(Exception):
    """Normalized error raised by web search providers."""

    def __init__(self, message: str, *, status_code: int = 502, retryable: bool = False):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.retryable = retryable


class BaseSearchProvider(ABC):
    name: str = "base"

    @abstractmethod
    def is_available(self) -> bool:
        """Return True if the search provider is configured with credentials."""

    @abstractmethod
    async def search(self, request: SearchRequest) -> SearchResponse:
        """Execute a web search and return normalized results."""
