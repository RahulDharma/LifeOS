"""Add agent_results JSON column to agent_execution_logs

Revision ID: 20261223_0003
Revises: 20261223_0002
Create Date: 2026-12-23 02:20:00
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "20261223_0003"
down_revision: Union[str, Sequence[str], None] = "20261223_0002"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("agent_execution_logs", sa.Column("agent_results", sa.JSON(), nullable=True))


def downgrade() -> None:
    op.drop_column("agent_execution_logs", "agent_results")
