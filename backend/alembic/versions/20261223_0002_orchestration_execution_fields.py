"""Add Phase 4 orchestration fields to agent_execution_logs

Revision ID: 20261223_0002
Revises: 20261223_0001
Create Date: 2026-12-23 02:05:00
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "20261223_0002"
down_revision: Union[str, Sequence[str], None] = "20261223_0001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("agent_execution_logs", sa.Column("selected_agents", sa.JSON(), nullable=True))
    op.add_column("agent_execution_logs", sa.Column("execution_plan", sa.JSON(), nullable=True))
    op.add_column(
        "agent_execution_logs",
        sa.Column("approval_status", sa.String(length=32), nullable=False, server_default="not_required"),
    )
    op.add_column("agent_execution_logs", sa.Column("provider", sa.String(length=32), nullable=True))
    op.add_column("agent_execution_logs", sa.Column("model", sa.String(length=120), nullable=True))
    op.add_column("agent_execution_logs", sa.Column("completed_at", sa.DateTime(), nullable=True))


def downgrade() -> None:
    op.drop_column("agent_execution_logs", "completed_at")
    op.drop_column("agent_execution_logs", "model")
    op.drop_column("agent_execution_logs", "provider")
    op.drop_column("agent_execution_logs", "approval_status")
    op.drop_column("agent_execution_logs", "execution_plan")
    op.drop_column("agent_execution_logs", "selected_agents")
