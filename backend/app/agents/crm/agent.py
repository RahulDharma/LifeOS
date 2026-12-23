import json

from app.agents.base.agent_context import AgentContext
from app.agents.base.agent_result import AgentResult
from app.agents.base.agent_schemas import AgentInput
from app.agents.base.base_agent import BaseAgent
from app.agents.crm.prompts import CRM_SYSTEM_PROMPT
from app.agents.crm.service import get_crm_followup_report


class CRMAgent(BaseAgent):
    agent_id = "crm"
    name = "CRM Agent"
    description = "Tracks customers, analyzes interaction history, and identifies follow-ups."
    supported_intents = ["customer_management"]
    capabilities = [
        "Retrieve active customers scoped to business",
        "Summarize customer interaction history",
        "Identify customers requiring follow-up",
        "Recommend next CRM actions",
    ]
    system_prompt = CRM_SYSTEM_PROMPT
    default_scope = "internal_read"

    async def execute(self, context: AgentContext, agent_input: AgentInput) -> AgentResult:
        report = get_crm_followup_report(context.db, business_id=context.business_id)
        prompt = (
            f"Business: {context.business_name}\n"
            f"User Request: {agent_input.instruction}\n"
            f"CRM Data:\n{json.dumps(report, indent=2)}\n\n"
            "Summarize customer status, who needs follow-up, and recommended next actions."
        )
        summary = await self._call_llm(context, user_prompt=prompt)
        if summary is None:
            summary = (
                f"Active customers: {report['total_active_customers']}. "
                f"Customers needing follow-up: {report['followup_needed_count']}."
            )

        return AgentResult(
            agent_id=self.agent_id,
            agent_name=self.name,
            step_number=agent_input.step_number,
            status="completed",
            operation_scope="internal_read",
            summary=summary,
            data=report,
        )
