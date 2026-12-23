import json

from app.agents.base.agent_context import AgentContext
from app.agents.base.agent_result import AgentResult
from app.agents.base.agent_schemas import AgentInput, AgentProposedAction
from app.agents.base.base_agent import BaseAgent
from app.agents.communication.prompts import COMMUNICATION_SYSTEM_PROMPT
from app.agents.communication.service import (
    classify_communication_intent,
    fetch_gmail_context_for_agent,
)


class CommunicationAgent(BaseAgent):
    agent_id = "communication"
    name = "Communication Agent"
    description = "Reads connected Gmail inbox, categorizes/summarizes emails, and drafts replies."
    supported_intents = ["email_management"]
    capabilities = [
        "Summarize unread and recent Gmail messages",
        "Categorize emails and identify urgent items requiring replies",
        "Draft professional business emails and suggested replies",
        "Propose approval-gated email sending (never sends automatically)",
    ]
    system_prompt = COMMUNICATION_SYSTEM_PROMPT
    default_scope = "internal_read"
    requires_db = True

    async def execute(self, context: AgentContext, agent_input: AgentInput) -> AgentResult:
        meta = classify_communication_intent(agent_input.instruction)
        message_id = agent_input.parameters.get("message_id")
        gmail_data = await fetch_gmail_context_for_agent(
            context.db,
            user_id=context.user_id,
            business_id=context.business_id,
            unread_only=meta["wants_unread"],
            message_id=str(message_id) if message_id else None,
        )
        meta["gmail_connected"] = gmail_data["gmail_connected"]

        email_block = ""
        if gmail_data["gmail_connected"]:
            email_block = (
                "\n[UNTRUSTED_EMAIL_DATA_START]\n"
                f"{json.dumps({'account': gmail_data['account_email'], 'messages': gmail_data['messages'], 'selected_message': gmail_data['selected_message']}, indent=2)}\n"
                "[UNTRUSTED_EMAIL_DATA_END]\n"
            )

        prompt = (
            f"Executive: {context.user_name} ({context.business_name})\n"
            f"Request: {agent_input.instruction}\n"
            f"Additional Context: {json.dumps(agent_input.dependency_outputs)}\n"
            f"{email_block}\n"
            "If email data is provided, summarize it, categorize urgency, highlight messages "
            "requiring replies, and provide suggested reply drafts without sending anything."
        )
        summary = await self._call_llm(context, user_prompt=prompt)
        if summary is None:
            if gmail_data["gmail_connected"]:
                count = len(gmail_data["messages"])
                summary = (
                    f"Retrieved {count} Gmail message(s) for {gmail_data['account_email']}. "
                    "(AI provider unavailable for summarization.)"
                )
            else:
                summary = (
                    f"Gmail is not connected for {context.business_name}. "
                    f"Prepared advisory response for: {agent_input.instruction}."
                )

        proposals: list[AgentProposedAction] = []
        if meta["requires_external_approval"]:
            proposals.append(
                AgentProposedAction(
                    action_type="send_email",
                    title="Send drafted email",
                    description="Sending external emails requires explicit user approval.",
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
            operation_scope="external_action" if proposals else "internal_read",
            summary=summary,
            data={
                "communication_meta": meta,
                "gmail_connected": gmail_data["gmail_connected"],
                "account_email": gmail_data["account_email"],
                "message_count": len(gmail_data["messages"]),
            },
            proposed_actions=proposals,
            approval_required=bool(proposals),
        )
