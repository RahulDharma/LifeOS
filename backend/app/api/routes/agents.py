from fastapi import APIRouter, Depends, HTTPException, status

from app.agents import agent_registry
from app.agents.base.agent_schemas import AgentMetadata
from app.api.deps import get_current_user
from app.models.user import User

router = APIRouter(prefix="/agents", tags=["agents"])


@router.get("", response_model=list[AgentMetadata])
def list_registered_agents(_: User = Depends(get_current_user)) -> list[AgentMetadata]:
    return agent_registry.list_agents()


@router.get("/{agent_id}", response_model=AgentMetadata)
def get_agent_detail(
    agent_id: str,
    _: User = Depends(get_current_user),
) -> AgentMetadata:
    agent = agent_registry.get(agent_id)
    if agent is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Agent not found")
    return agent.get_metadata()


@router.get("/{agent_id}/capabilities")
def get_agent_capabilities(
    agent_id: str,
    _: User = Depends(get_current_user),
) -> dict:
    agent = agent_registry.get(agent_id)
    if agent is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Agent not found")
    meta = agent.get_metadata()
    return {
        "agent_id": meta.agent_id,
        "name": meta.name,
        "supported_intents": meta.supported_intents,
        "capabilities": meta.capabilities,
        "default_scope": meta.default_scope,
        "available": meta.available,
    }
