from dataclasses import dataclass, field
from typing import Any
from uuid import UUID

from sqlalchemy.orm import Session


@dataclass
class AgentContext:
    """Authenticated execution context passed to specialized agents."""

    db: Session
    user_id: UUID
    business_id: UUID
    conversation_id: UUID | None
    execution_id: UUID
    user_message: str
    user_name: str
    business_name: str
    business_industry: str = "General"
    business_currency: str = "USD"
    provider: str = "gemini"
    model: str = "gemini-2.5-flash"
    role: str = "owner"
    can_approve_sensitive_actions: bool = True
    allowed_agents: list[str] = field(default_factory=lambda: ["*"])
    business_metadata: dict[str, Any] = field(default_factory=dict)

    def is_agent_permitted(self, agent_id: str) -> bool:
        return "*" in self.allowed_agents or agent_id in self.allowed_agents
