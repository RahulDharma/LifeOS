from app.agents.base.agent_context import AgentContext
from app.agents.base.agent_result import AgentResult
from app.agents.base.agent_schemas import AgentInput, AgentProposedAction
from app.agents.base.base_agent import BaseAgent
from app.agents.marketing.prompts import MARKETING_SYSTEM_PROMPT
from app.agents.marketing.service import analyze_marketing_request


class MarketingAgent(BaseAgent):
    agent_id = "marketing"
    name = "Marketing Agent"
    description = "Creates marketing strategies, content calendars, and promotional copy drafts."
    supported_intents = ["marketing"]
    capabilities = [
        "Create multi-day social media content plans",
        "Draft promotional campaigns and engagement copy",
        "Suggest target audiences and positioning",
    ]
    system_prompt = MARKETING_SYSTEM_PROMPT
    default_scope = "response_only"
    requires_db = False

    async def execute(self, context: AgentContext, agent_input: AgentInput) -> AgentResult:
        meta = analyze_marketing_request(agent_input.instruction)
        prompt = (
            f"Business: {context.business_name} (Industry: {context.business_industry})\n"
            f"Marketing Request: {agent_input.instruction}\n\n"
            "Generate a practical, ready-to-review marketing deliverable."
        )
        summary = await self._call_llm(context, user_prompt=prompt)
        if summary is None:
            summary = (
                f"Prepared marketing draft/plan for {context.business_name}: {agent_input.instruction}. "
                "(External publishing is not connected.)"
            )

        proposals: list[AgentProposedAction] = []
        if meta["wants_external_publish"]:
            proposals.append(
                AgentProposedAction(
                    action_type="publish_marketing",
                    title="Publish marketing content",
                    description="Publishing marketing content externally requires explicit user approval.",
                    operation_scope="external_action",
                    risk_level="sensitive",
                    requires_approval=True,
                )
            )

        return AgentResult(
            agent_id=self.agent_id,
            agent_name=self.name,
            step_number=agent_input.step_number,
            status="awaiting_approval" if proposals else "completed",
            operation_scope="external_action" if proposals else "response_only",
            summary=summary,
            data={"marketing_meta": meta, "content": summary},
            proposed_actions=proposals,
            approval_required=bool(proposals),
        )
