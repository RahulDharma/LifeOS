import json

from app.agents.base.agent_context import AgentContext
from app.agents.base.agent_result import AgentResult
from app.agents.base.agent_schemas import AgentInput
from app.agents.base.base_agent import BaseAgent
from app.agents.research.prompts import RESEARCH_SYSTEM_PROMPT
from app.agents.research.service import build_research_plan_structure


class ResearchAgent(BaseAgent):
    agent_id = "research"
    name = "Research Agent"
    description = "Structures research objectives, competitor frameworks, and document analysis."
    supported_intents = ["research"]
    capabilities = [
        "Structure research objectives and information gaps",
        "Build competitor analysis frameworks",
        "Analyze user-provided documents and notes",
    ]
    system_prompt = RESEARCH_SYSTEM_PROMPT
    default_scope = "response_only"
    requires_db = False

    async def execute(self, context: AgentContext, agent_input: AgentInput) -> AgentResult:
        structure = build_research_plan_structure(agent_input.instruction, context.business_industry)
        prompt = (
            f"Business: {context.business_name} (Industry: {context.business_industry})\n"
            f"Research Request: {agent_input.instruction}\n"
            f"Structure:\n{json.dumps(structure, indent=2)}\n\n"
            "Produce a structured research brief/framework and clearly note any information gaps."
        )
        summary = await self._call_llm(context, user_prompt=prompt)
        if summary is None:
            summary = (
                f"Structured research plan prepared for '{structure['topic']}' "
                "(live web search is not enabled yet; analysis is framework-based)."
            )

        return AgentResult(
            agent_id=self.agent_id,
            agent_name=self.name,
            step_number=agent_input.step_number,
            status="completed",
            operation_scope="response_only",
            summary=summary,
            data=structure,
        )
