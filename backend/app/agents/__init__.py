"""LifeOS Specialized AI Agents and AgentRegistry initialization."""

from app.agents.base.agent_registry import agent_registry
from app.agents.business_intelligence.agent import BusinessIntelligenceAgent
from app.agents.calendar_scheduler.agent import CalendarSchedulerAgent
from app.agents.communication.agent import CommunicationAgent
from app.agents.crm.agent import CRMAgent
from app.agents.executive_assistant.agent import ExecutiveAssistantAgent
from app.agents.marketing.agent import MarketingAgent
from app.agents.research.agent import ResearchAgent


def register_default_agents() -> None:
    """Register all 7 specialized LifeOS agents if not already registered."""
    agents = (
        ExecutiveAssistantAgent(),
        CommunicationAgent(),
        CalendarSchedulerAgent(),
        CRMAgent(),
        BusinessIntelligenceAgent(),
        ResearchAgent(),
        MarketingAgent(),
    )
    for agent in agents:
        if not agent_registry.has_agent(agent.agent_id):
            agent_registry.register(agent)


register_default_agents()

__all__ = ["agent_registry", "register_default_agents"]
