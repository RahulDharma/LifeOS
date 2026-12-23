import time
from abc import ABC, abstractmethod

from app.agents.base.agent_context import AgentContext
from app.agents.base.agent_result import AgentResult
from app.agents.base.agent_schemas import AgentInput, AgentMetadata, AgentOperationScope
from app.ai.providers.base import AIProviderError
from app.ai.schemas.ai_request import AIMessageItem, AIProviderGenerateRequest
from app.ai.services.provider_manager import provider_manager


class BaseAgent(ABC):
    """Abstract base class for all specialized LifeOS agents."""

    agent_id: str
    name: str
    description: str
    supported_intents: list[str]
    capabilities: list[str]
    system_prompt: str
    default_scope: AgentOperationScope = "internal_read"
    requires_db: bool = True

    def get_metadata(self) -> AgentMetadata:
        return AgentMetadata(
            agent_id=self.agent_id,
            name=self.name,
            description=self.description,
            supported_intents=self.supported_intents,
            capabilities=self.capabilities,
            requires_db=self.requires_db,
            default_scope=self.default_scope,
            available=True,
        )

    def validate_permissions(self, context: AgentContext) -> bool:
        return context.is_agent_permitted(self.agent_id)

    async def _call_llm(
        self,
        context: AgentContext,
        *,
        user_prompt: str,
        system_prompt: str | None = None,
        temperature: float = 0.25,
        max_tokens: int = 700,
    ) -> str | None:
        """Reuse existing ProviderManager (Gemini / OpenRouter) with safe fallback."""
        try:
            provider, model = provider_manager.resolve_provider_and_model(
                provider_name=context.provider,
                model_name=context.model,
            )
            req = AIProviderGenerateRequest(
                messages=[AIMessageItem(role="user", content=user_prompt)],
                system_instruction=system_prompt or self.system_prompt,
                model=model,
                temperature=temperature,
                max_tokens=max_tokens,
                structured_output=False,
            )
            res = await provider.generate(req)
            return res.raw_text.strip() or res.structured.message
        except AIProviderError:
            return None

    async def run(self, context: AgentContext, agent_input: AgentInput) -> AgentResult:
        started = time.perf_counter()
        if not self.validate_permissions(context):
            return AgentResult(
                agent_id=self.agent_id,
                agent_name=self.name,
                step_number=agent_input.step_number,
                status="failed",
                operation_scope=agent_input.operation_scope,
                summary=f"Permission denied for agent '{self.agent_id}'.",
                error_message="Agent is not permitted for this user/business.",
                duration_ms=int((time.perf_counter() - started) * 1000),
            )

        try:
            result = await self.execute(context, agent_input)
            result.duration_ms = int((time.perf_counter() - started) * 1000)
            return result
        except Exception as exc:
            return AgentResult(
                agent_id=self.agent_id,
                agent_name=self.name,
                step_number=agent_input.step_number,
                status="failed",
                operation_scope=agent_input.operation_scope,
                summary=f"{self.name} encountered an error while processing step {agent_input.step_number}.",
                error_message=str(exc),
                duration_ms=int((time.perf_counter() - started) * 1000),
            )

    @abstractmethod
    async def execute(self, context: AgentContext, agent_input: AgentInput) -> AgentResult:
        """Implement domain logic and return a validated AgentResult."""
