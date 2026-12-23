import json

from app.agents.base.agent_context import AgentContext
from app.agents.base.agent_result import AgentResult
from app.agents.base.agent_schemas import AgentInput
from app.agents.base.base_agent import BaseAgent
from app.agents.business_intelligence.prompts import BI_SYSTEM_PROMPT
from app.agents.business_intelligence.service import compute_business_metrics


class BusinessIntelligenceAgent(BaseAgent):
    agent_id = "business_intelligence"
    name = "Business Intelligence Agent"
    description = "Analyzes recorded revenue, expenses, business activities, and operational KPIs."
    supported_intents = ["business_analysis"]
    capabilities = [
        "Summarize recorded revenue and expenses",
        "Analyze business activity logs and task completion",
        "Identify missing metrics without fabricating numbers",
        "Generate operational recommendations",
    ]
    system_prompt = BI_SYSTEM_PROMPT
    default_scope = "internal_read"

    async def execute(self, context: AgentContext, agent_input: AgentInput) -> AgentResult:
        metrics = compute_business_metrics(
            context.db,
            business_id=context.business_id,
            currency=context.business_currency,
        )

        prompt = (
            f"Business: {context.business_name} ({context.business_industry})\n"
            f"User Request: {agent_input.instruction}\n"
            f"Verified Database Metrics:\n{json.dumps(metrics, indent=2)}\n\n"
            "Summarize performance using ONLY the verified figures above. If data is missing, say so explicitly."
        )
        summary = await self._call_llm(context, user_prompt=prompt)
        if summary is None:
            if metrics["has_financial_data"]:
                summary = (
                    f"Recorded revenue: {metrics['revenue_total']} {metrics['currency']}, "
                    f"expenses: {metrics['expense_total']} {metrics['currency']}, "
                    f"open tasks: {metrics['open_tasks']}."
                )
            else:
                summary = (
                    f"Insufficient financial data for {context.business_name}: "
                    f"{'; '.join(metrics['missing_data'])}. "
                    f"Operational tasks: {metrics['open_tasks']} open, {metrics['completed_tasks']} completed."
                )

        return AgentResult(
            agent_id=self.agent_id,
            agent_name=self.name,
            step_number=agent_input.step_number,
            status="completed",
            operation_scope="internal_read",
            summary=summary,
            data=metrics,
        )
