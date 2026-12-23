from app.agents.base.agent_context import AgentContext
from app.agents.base.agent_result import AgentResult
from app.agents.base.agent_schemas import AgentInput
from app.agents.base.base_agent import BaseAgent
from app.agents.research.prompts import RESEARCH_SYSTEM_PROMPT
from app.agents.research.service import run_live_research_for_agent


class ResearchAgent(BaseAgent):
    agent_id = "research"
    name = "Research Agent"
    description = "Performs live web research via Tavily, compares sources, and generates cited reports."
    supported_intents = ["research"]
    capabilities = [
        "Live web search via Tavily Search API",
        "Competitor, market, pricing, and industry analysis",
        "Source deduplication and numbered citation generation",
        "Structured 10-section research reports persisted in MySQL",
    ]
    system_prompt = RESEARCH_SYSTEM_PROMPT
    default_scope = "internal_read"
    requires_db = False

    async def execute(self, context: AgentContext, agent_input: AgentInput) -> AgentResult:
        res = await run_live_research_for_agent(
            db=context.db,
            user_id=context.user_id,
            business_id=context.business_id,
            business_name=context.business_name,
            business_industry=context.business_industry,
            conversation_id=context.conversation_id,
            instruction=agent_input.instruction,
            provider=context.provider,
            model=context.model,
        )

        report = res.report
        if report.live_web_used:
            findings_preview = "\n".join(f"- {item}" for item in report.key_findings[:4])
            citations_preview = "\n".join(
                f"[{c.id}] {c.title} ({c.domain}) - {c.url}"
                for c in report.citations[:5]
            )
            summary = (
                f"{report.executive_summary}\n\n"
                + (f"Key Findings:\n{findings_preview}\n\n" if findings_preview else "")
                + (f"Sources:\n{citations_preview}" if citations_preview else "")
            ).strip()
        else:
            summary = report.executive_summary

        return AgentResult(
            agent_id=self.agent_id,
            agent_name=self.name,
            step_number=agent_input.step_number,
            status="completed",
            operation_scope="internal_read",
            summary=summary,
            data={
                "report_id": str(res.id) if res.id else None,
                "research_type": res.research_type,
                "live_web_access": report.live_web_used,
                "live_web_used": report.live_web_used,
                "source_count": len(res.sources),
                "citation_count": len(report.citations),
                "report": report.model_dump(mode="json"),
                "sources": [s.model_dump(mode="json") for s in res.sources],
            },
        )
