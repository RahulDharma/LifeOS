"""Add research_reports table for Phase 6 Step 3

Revision ID: 20261223_0004
Revises: 20261223_0003
Create Date: 2026-12-23 22:52:00
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "20261223_0004"
down_revision: Union[str, Sequence[str], None] = "20261223_0003"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "research_reports",
        sa.Column("user_id", sa.CHAR(36), nullable=False),
        sa.Column("business_id", sa.CHAR(36), nullable=False),
        sa.Column("conversation_id", sa.CHAR(36), nullable=True),
        sa.Column("research_query", sa.String(length=500), nullable=False),
        sa.Column("research_type", sa.String(length=64), nullable=False),
        sa.Column("report_content", sa.JSON(), nullable=False),
        sa.Column("sources_json", sa.JSON(), nullable=False),
        sa.Column("provider", sa.String(length=50), nullable=True),
        sa.Column("model", sa.String(length=120), nullable=True),
        sa.Column("id", sa.CHAR(36), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["business_id"], ["businesses.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["conversation_id"], ["conversations.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_unicode_ci",
        mysql_engine="InnoDB",
    )
    op.create_index(
        "ix_research_reports_business_created",
        "research_reports",
        ["business_id", "created_at"],
        unique=False,
    )
    op.create_index(
        "ix_research_reports_user_created",
        "research_reports",
        ["user_id", "created_at"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_research_reports_user_created", table_name="research_reports")
    op.drop_index("ix_research_reports_business_created", table_name="research_reports")
    op.drop_table("research_reports")
