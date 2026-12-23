from app.agents.base.agent_schemas import AgentMetadata
from app.agents.base.base_agent import BaseAgent


class DuplicateAgentError(ValueError):
    """Raised when registering an agent with an already-registered agent_id."""


class AgentRegistry:
    """Centralized registry for LifeOS specialized agents."""

    def __init__(self) -> None:
        self._agents: dict[str, BaseAgent] = {}

    def register(self, agent: BaseAgent) -> None:
        if agent.agent_id in self._agents:
            raise DuplicateAgentError(f"Agent '{agent.agent_id}' is already registered.")
        self._agents[agent.agent_id] = agent

    def get(self, agent_id: str) -> BaseAgent | None:
        return self._agents.get(agent_id)

    def has_agent(self, agent_id: str) -> bool:
        return agent_id in self._agents

    def list_agents(self) -> list[AgentMetadata]:
        return [agent.get_metadata() for agent in self._agents.values()]

    def find_by_intent(self, intent: str) -> list[BaseAgent]:
        return [
            agent
            for agent in self._agents.values()
            if intent in agent.supported_intents
        ]

    def clear(self) -> None:
        self._agents.clear()


agent_registry = AgentRegistry()
