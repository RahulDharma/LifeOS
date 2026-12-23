import uuid

from sqlalchemy import ForeignKey, Index, JSON, String
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base
from app.models.base import GUID, UUIDTimestampMixin


class ResearchReport(Base, UUIDTimestampMixin):
    __tablename__ = "research_reports"
    __table_args__ = (
        Index("ix_research_reports_business_created", "business_id", "created_at"),
        Index("ix_research_reports_user_created", "user_id", "created_at"),
        {
            "mysql_engine": "InnoDB",
            "mysql_charset": "utf8mb4",
            "mysql_collate": "utf8mb4_unicode_ci",
        },
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        GUID(),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    business_id: Mapped[uuid.UUID] = mapped_column(
        GUID(),
        ForeignKey("businesses.id", ondelete="CASCADE"),
        nullable=False,
    )
    conversation_id: Mapped[uuid.UUID | None] = mapped_column(
        GUID(),
        ForeignKey("conversations.id", ondelete="SET NULL"),
        nullable=True,
    )
    research_query: Mapped[str] = mapped_column(String(500), nullable=False)
    research_type: Mapped[str] = mapped_column(String(64), default="general_research", nullable=False)
    report_content: Mapped[dict] = mapped_column(JSON, nullable=False)
    sources_json: Mapped[list[dict]] = mapped_column(JSON, default=list, nullable=False)
    provider: Mapped[str | None] = mapped_column(String(50), nullable=True)
    model: Mapped[str | None] = mapped_column(String(120), nullable=True)
