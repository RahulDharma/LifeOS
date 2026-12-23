import json

from app.agents.base.agent_context import AgentContext
from app.agents.base.agent_result import AgentResult
from app.agents.base.agent_schemas import AgentInput, AgentProposedAction
from app.agents.base.base_agent import BaseAgent
from app.agents.communication.prompts import COMMUNICATION_SYSTEM_PROMPT
from app.agents.communication.service import classify_communication_intent


class CommunicationAgent(BaseAgent):
    agent_id = "communication"
    name = "Communication Agent"
    description = "Drafts professional emails, summarizes threads, and prepares customer follow-ups."
    supported_intents = ["email_management"]
    capabilities = [
        "Draft professional business emails and follow-ups",
        "Summarize user-provided conversations",
        "Categorize communication urgency",
        "Propose approval-gated email sending (Gmail integration in Phase 6)",
    ]
    system_prompt = COMMUNICATION_SYSTEM_PROMPT
    default_scope = "external_action"
    requires_db = False

    async def execute(self, context: AgentContext, agent_input: AgentInput) -> AgentResult:
        meta = classify_communication_intent(agent_input.instruction)
        prompt = (
            f"Executive: {context.user_name} ({context.business_name})\n"
            f"Request: {agent_input.instruction}\n"
            f"Additional Context: {json.dumps(agent_input.dependency_outputs)}\n\n"
            "Draft the requested email or communication summary clearly."
        )
        draft_text = await self._call_llm(context, user_prompt=prompt)
        if draft_text is None:
            draft_text = (
                f"Subject: Follow-up from {context.business_name}\n\n"
                f"Draft prepared for: {agent_input.instruction}. "
                "(Review required before sending; Gmail is not connected yet.)"
            )

        proposals: list[AgentProposedAction] = []
        if meta["requires_external_approval"]:
            proposals.append(
                AgentProposedAction(
                    action_type="send_email",
                    title="Send drafted email",
                    description="Sending external emails requires explicit user approval and Phase 6 Gmail integration.",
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
            summary=draft_text,
            data={"communication_meta": meta, "draft": draft_text},
            proposed_actions=proposals,
            approval_required=bool(proposals),
        )
