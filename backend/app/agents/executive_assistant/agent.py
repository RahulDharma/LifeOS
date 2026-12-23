import json

from app.agents.base.agent_context import AgentContext
from app.agents.base.agent_result import AgentResult
from app.agents.base.agent_schemas import AgentInput
from app.agents.base.base_agent import BaseAgent
from app.agents.executive_assistant.prompts import EXECUTIVE_ASSISTANT_SYSTEM_PROMPT
from app.agents.executive_assistant.service import get_executive_snapshot


class ExecutiveAssistantAgent(BaseAgent):
    agent_id = "executive_assistant"
    name = "Executive Assistant"
    description = "Manages daily briefings, task prioritization, overdue items, and reminders."
    supported_intents = [
        "general_question",
        "daily_briefing",
        "task_management",
        "task_prioritization",
        "reminder_management",
        "multi_step_workflow",
        "unknown",
    ]
    capabilities = [
        "Retrieve and prioritize open tasks",
        "Identify overdue tasks and pending reminders",
        "Prepare daily executive briefings from live workspace data",
        "Synthesize multi-agent outputs",
    ]
    system_prompt = EXECUTIVE_ASSISTANT_SYSTEM_PROMPT
    default_scope = "internal_read"

    async def execute(self, context: AgentContext, agent_input: AgentInput) -> AgentResult:
        snapshot = get_executive_snapshot(context.db, business_id=context.business_id)

        prompt = (
            f"Business: {context.business_name}\n"
            f"User Request: {agent_input.instruction}\n"
            f"Workspace Snapshot:\n{json.dumps(snapshot, indent=2)}\n"
            f"Sibling Agent Outputs:\n{json.dumps(agent_input.dependency_outputs, indent=2)}\n\n"
            "Provide a concise, grounded executive summary based strictly on the data above."
        )
        llm_summary = await self._call_llm(context, user_prompt=prompt)
        if llm_summary is None:
            llm_summary = (
                f"Found {snapshot['open_task_count']} open tasks "
                f"({snapshot['overdue_task_count']} overdue), "
                f"{len(snapshot['pending_reminders'])} pending reminders, and "
                f"{len(snapshot['recent_activities'])} recent business activities."
            )

        return AgentResult(
            agent_id=self.agent_id,
            agent_name=self.name,
            step_number=agent_input.step_number,
            status="completed",
            operation_scope="internal_read",
            summary=llm_summary,
            data=snapshot,
        )
