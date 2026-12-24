from abc import ABC, abstractmethod
from uuid import UUID

from sqlalchemy.orm import Session

from app.communications.schemas import (
    SourceStatusInfo,
    UnifiedCommunicationDetail,
    UnifiedCommunicationItem,
)


class BaseCommunicationAdapter(ABC):
    source_name: str = "base"

    @abstractmethod
    async def fetch_items(
        self,
        db: Session,
        *,
        user_id: UUID,
        business_id: UUID,
        limit: int = 30,
    ) -> tuple[list[UnifiedCommunicationItem], SourceStatusInfo]:
        """Fetch normalized communication items and source status."""

    @abstractmethod
    async def fetch_detail(
        self,
        db: Session,
        *,
        user_id: UUID,
        business_id: UUID,
        source_record_id: str,
    ) -> UnifiedCommunicationDetail:
        """Fetch detailed view of a single communication record."""
