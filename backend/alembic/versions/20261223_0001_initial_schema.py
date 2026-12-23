"""Initial LifeOS Phase 2 MySQL 8 schema (15 core tables)

Revision ID: 20261223_0001
Revises:
Create Date: 2026-12-23 00:30:00
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "20261223_0001"
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

MYSQL_TABLE_ARGS = {
    "mysql_engine": "InnoDB",
    "mysql_charset": "utf8mb4",
    "mysql_collate": "utf8mb4_unicode_ci",
}


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.CHAR(length=36), primary_key=True, nullable=False),
        sa.Column("email", sa.String(length=255), nullable=False),
        sa.Column("full_name", sa.String(length=120), nullable=False),
        sa.Column("hashed_password", sa.String(length=255), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("1")),
        sa.Column("is_superuser", sa.Boolean(), nullable=False, server_default=sa.text("0")),
        sa.Column("last_login_at", sa.DateTime(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        **MYSQL_TABLE_ARGS,
    )
    op.create_index("ix_users_email", "users", ["email"], unique=True)

    op.create_table(
        "businesses",
        sa.Column("id", sa.CHAR(length=36), primary_key=True, nullable=False),
        sa.Column("owner_id", sa.CHAR(length=36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(length=140), nullable=False),
        sa.Column("industry", sa.String(length=100), nullable=False, server_default="General"),
        sa.Column("timezone", sa.String(length=64), nullable=False, server_default="UTC"),
        sa.Column("currency", sa.String(length=8), nullable=False, server_default="USD"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("1")),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("owner_id", "name", name="uq_businesses_owner_name"),
        **MYSQL_TABLE_ARGS,
    )
    op.create_index("ix_businesses_owner_id", "businesses", ["owner_id"])

    op.create_table(
        "user_permissions",
        sa.Column("id", sa.CHAR(length=36), primary_key=True, nullable=False),
        sa.Column("user_id", sa.CHAR(length=36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("business_id", sa.CHAR(length=36), sa.ForeignKey("businesses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("role", sa.String(length=32), nullable=False, server_default="owner"),
        sa.Column("can_approve_sensitive_actions", sa.Boolean(), nullable=False, server_default=sa.text("1")),
        sa.Column("allowed_agents", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("user_id", "business_id", name="uq_user_permissions_user_business"),
        **MYSQL_TABLE_ARGS,
    )
    op.create_index("ix_user_permissions_user_business", "user_permissions", ["user_id", "business_id"])

    op.create_table(
        "conversations",
        sa.Column("id", sa.CHAR(length=36), primary_key=True, nullable=False),
        sa.Column("user_id", sa.CHAR(length=36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("business_id", sa.CHAR(length=36), sa.ForeignKey("businesses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False, server_default="Executive Session"),
        sa.Column("status", sa.String(length=32), nullable=False, server_default="active"),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        **MYSQL_TABLE_ARGS,
    )
    op.create_index("ix_conversations_user_business", "conversations", ["user_id", "business_id"])

    op.create_table(
        "messages",
        sa.Column("id", sa.CHAR(length=36), primary_key=True, nullable=False),
        sa.Column("conversation_id", sa.CHAR(length=36), sa.ForeignKey("conversations.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", sa.CHAR(length=36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("role", sa.String(length=24), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("metadata_json", sa.JSON(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        **MYSQL_TABLE_ARGS,
    )
    op.create_index("ix_messages_conversation_created", "messages", ["conversation_id", "created_at"])

    op.create_table(
        "tasks",
        sa.Column("id", sa.CHAR(length=36), primary_key=True, nullable=False),
        sa.Column("user_id", sa.CHAR(length=36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("business_id", sa.CHAR(length=36), sa.ForeignKey("businesses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("due_at", sa.DateTime(), nullable=True),
        sa.Column("due_label", sa.String(length=64), nullable=False, server_default="Today"),
        sa.Column("priority", sa.String(length=16), nullable=False, server_default="medium"),
        sa.Column("category", sa.String(length=64), nullable=False, server_default="Executive"),
        sa.Column("completed", sa.Boolean(), nullable=False, server_default=sa.text("0")),
        sa.Column("completed_at", sa.DateTime(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        **MYSQL_TABLE_ARGS,
    )
    op.create_index("ix_tasks_business_user_completed", "tasks", ["business_id", "user_id", "completed"])

    op.create_table(
        "reminders",
        sa.Column("id", sa.CHAR(length=36), primary_key=True, nullable=False),
        sa.Column("user_id", sa.CHAR(length=36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("business_id", sa.CHAR(length=36), sa.ForeignKey("businesses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("task_id", sa.CHAR(length=36), sa.ForeignKey("tasks.id", ondelete="SET NULL"), nullable=True),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("remind_at", sa.DateTime(), nullable=False),
        sa.Column("status", sa.String(length=24), nullable=False, server_default="pending"),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        **MYSQL_TABLE_ARGS,
    )
    op.create_index("ix_reminders_business_remind_at", "reminders", ["business_id", "remind_at"])

    op.create_table(
        "calendar_events",
        sa.Column("id", sa.CHAR(length=36), primary_key=True, nullable=False),
        sa.Column("user_id", sa.CHAR(length=36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("business_id", sa.CHAR(length=36), sa.ForeignKey("businesses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("external_event_id", sa.String(length=255), nullable=True),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("start_at", sa.DateTime(), nullable=False),
        sa.Column("end_at", sa.DateTime(), nullable=False),
        sa.Column("location", sa.String(length=160), nullable=False, server_default="Google Meet"),
        sa.Column("participants", sa.JSON(), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False, server_default="confirmed"),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        **MYSQL_TABLE_ARGS,
    )
    op.create_index("ix_calendar_events_business_start", "calendar_events", ["business_id", "start_at"])

    op.create_table(
        "customers",
        sa.Column("id", sa.CHAR(length=36), primary_key=True, nullable=False),
        sa.Column("user_id", sa.CHAR(length=36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("business_id", sa.CHAR(length=36), sa.ForeignKey("businesses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(length=140), nullable=False),
        sa.Column("email", sa.String(length=255), nullable=True),
        sa.Column("phone", sa.String(length=40), nullable=True),
        sa.Column("company", sa.String(length=140), nullable=False, server_default=""),
        sa.Column("stage", sa.String(length=64), nullable=False, server_default="Lead"),
        sa.Column("status", sa.String(length=32), nullable=False, server_default="active"),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("business_id", "email", name="uq_customers_business_email"),
        **MYSQL_TABLE_ARGS,
    )
    op.create_index("ix_customers_business_stage", "customers", ["business_id", "stage"])

    op.create_table(
        "customer_interactions",
        sa.Column("id", sa.CHAR(length=36), primary_key=True, nullable=False),
        sa.Column("customer_id", sa.CHAR(length=36), sa.ForeignKey("customers.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", sa.CHAR(length=36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("business_id", sa.CHAR(length=36), sa.ForeignKey("businesses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("channel", sa.String(length=32), nullable=False, server_default="note"),
        sa.Column("summary", sa.Text(), nullable=False),
        sa.Column("next_step", sa.String(length=255), nullable=True),
        sa.Column("occurred_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        **MYSQL_TABLE_ARGS,
    )
    op.create_index("ix_customer_interactions_customer_occurred", "customer_interactions", ["customer_id", "occurred_at"])

    op.create_table(
        "business_activities",
        sa.Column("id", sa.CHAR(length=36), primary_key=True, nullable=False),
        sa.Column("user_id", sa.CHAR(length=36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("business_id", sa.CHAR(length=36), sa.ForeignKey("businesses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("activity_type", sa.String(length=32), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("amount", sa.Numeric(precision=12, scale=2), nullable=True),
        sa.Column("currency", sa.String(length=8), nullable=False, server_default="USD"),
        sa.Column("metadata_json", sa.JSON(), nullable=True),
        sa.Column("recorded_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        **MYSQL_TABLE_ARGS,
    )
    op.create_index("ix_business_activities_business_recorded", "business_activities", ["business_id", "recorded_at"])

    op.create_table(
        "agent_execution_logs",
        sa.Column("id", sa.CHAR(length=36), primary_key=True, nullable=False),
        sa.Column("user_id", sa.CHAR(length=36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("business_id", sa.CHAR(length=36), sa.ForeignKey("businesses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("conversation_id", sa.CHAR(length=36), sa.ForeignKey("conversations.id", ondelete="SET NULL"), nullable=True),
        sa.Column("agent_name", sa.String(length=80), nullable=False),
        sa.Column("intent", sa.String(length=80), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False, server_default="completed"),
        sa.Column("input_summary", sa.Text(), nullable=True),
        sa.Column("output_summary", sa.Text(), nullable=True),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column("duration_ms", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        **MYSQL_TABLE_ARGS,
    )
    op.create_index("ix_agent_logs_business_created", "agent_execution_logs", ["business_id", "created_at"])

    op.create_table(
        "connected_integrations",
        sa.Column("id", sa.CHAR(length=36), primary_key=True, nullable=False),
        sa.Column("user_id", sa.CHAR(length=36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("business_id", sa.CHAR(length=36), sa.ForeignKey("businesses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("provider", sa.String(length=64), nullable=False),
        sa.Column("account_email", sa.String(length=255), nullable=True),
        sa.Column("status", sa.String(length=32), nullable=False, server_default="disconnected"),
        sa.Column("encrypted_credentials", sa.Text(), nullable=True),
        sa.Column("scopes", sa.JSON(), nullable=False),
        sa.Column("expires_at", sa.DateTime(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("user_id", "business_id", "provider", name="uq_integrations_user_biz_provider"),
        **MYSQL_TABLE_ARGS,
    )
    op.create_index("ix_integrations_user_business", "connected_integrations", ["user_id", "business_id"])

    op.create_table(
        "memory_records",
        sa.Column("id", sa.CHAR(length=36), primary_key=True, nullable=False),
        sa.Column("user_id", sa.CHAR(length=36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("business_id", sa.CHAR(length=36), sa.ForeignKey("businesses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("scope", sa.String(length=32), nullable=False, server_default="business_context"),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("source", sa.String(length=64), nullable=False, server_default="user"),
        sa.Column("importance", sa.Float(), nullable=False, server_default="0.5"),
        sa.Column("embedding_metadata", sa.JSON(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        **MYSQL_TABLE_ARGS,
    )
    op.create_index("ix_memory_records_user_business_scope", "memory_records", ["user_id", "business_id", "scope"])

    op.create_table(
        "approval_requests",
        sa.Column("id", sa.CHAR(length=36), primary_key=True, nullable=False),
        sa.Column("user_id", sa.CHAR(length=36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("business_id", sa.CHAR(length=36), sa.ForeignKey("businesses.id", ondelete="CASCADE"), nullable=False),
        sa.Column("agent_name", sa.String(length=80), nullable=False),
        sa.Column("action_type", sa.String(length=64), nullable=False),
        sa.Column("risk_level", sa.String(length=24), nullable=False, server_default="sensitive"),
        sa.Column("summary", sa.Text(), nullable=False),
        sa.Column("payload_json", sa.JSON(), nullable=True),
        sa.Column("status", sa.String(length=24), nullable=False, server_default="pending"),
        sa.Column("decided_at", sa.DateTime(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        **MYSQL_TABLE_ARGS,
    )
    op.create_index("ix_approval_requests_user_business_status", "approval_requests", ["user_id", "business_id", "status"])


def downgrade() -> None:
    op.drop_index("ix_approval_requests_user_business_status", table_name="approval_requests")
    op.drop_table("approval_requests")

    op.drop_index("ix_memory_records_user_business_scope", table_name="memory_records")
    op.drop_table("memory_records")

    op.drop_index("ix_integrations_user_business", table_name="connected_integrations")
    op.drop_table("connected_integrations")

    op.drop_index("ix_agent_logs_business_created", table_name="agent_execution_logs")
    op.drop_table("agent_execution_logs")

    op.drop_index("ix_business_activities_business_recorded", table_name="business_activities")
    op.drop_table("business_activities")

    op.drop_index("ix_customer_interactions_customer_occurred", table_name="customer_interactions")
    op.drop_table("customer_interactions")

    op.drop_index("ix_customers_business_stage", table_name="customers")
    op.drop_table("customers")

    op.drop_index("ix_calendar_events_business_start", table_name="calendar_events")
    op.drop_table("calendar_events")

    op.drop_index("ix_reminders_business_remind_at", table_name="reminders")
    op.drop_table("reminders")

    op.drop_index("ix_tasks_business_user_completed", table_name="tasks")
    op.drop_table("tasks")

    op.drop_index("ix_messages_conversation_created", table_name="messages")
    op.drop_table("messages")

    op.drop_index("ix_conversations_user_business", table_name="conversations")
    op.drop_table("conversations")

    op.drop_index("ix_user_permissions_user_business", table_name="user_permissions")
    op.drop_table("user_permissions")

    op.drop_index("ix_businesses_owner_id", table_name="businesses")
    op.drop_table("businesses")

    op.drop_index("ix_users_email", table_name="users")
    op.drop_table("users")
