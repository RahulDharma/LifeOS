import json

from app.agents.base.agent_context import AgentContext
from app.agents.base.agent_result import AgentResult
from app.agents.base.agent_schemas import AgentInput, AgentProposedAction
from app.agents.base.base_agent import BaseAgent
from app.agents.calendar_scheduler.prompts import CALENDAR_SYSTEM_PROMPT
from app.agents.calendar_scheduler.service import analyze_calendar


class CalendarSchedulerAgent(BaseAgent):
    agent_id = "calendar_scheduler"
    name = "Calendar Scheduler"
    description = "Analyzes LifeOS calendar events, detects conflicts, and proposes schedules."
    supported_intents = ["calendar_management"]
    capabilities = [
        "Inspect upcoming LifeOS calendar events",
        "Detect overlapping meeting conflicts",
        "Suggest open time slots",
        "Propose approval-gated meeting bookings/reschedules",
    ]
    system_prompt = CALENDAR_SYSTEM_PROMPT
    default_scope = "internal_read"

    async def execute(self, context: AgentContext, agent_input: AgentInput) -> AgentResult:
        cal_data = analyze_calendar(context.db, business_id=context.business_id)
        lowered = agent_input.instruction.lower()
        wants_booking = any(
            kw in lowered for kw in ("book", "schedule", "reschedule", "cancel", "invite", "set up")
        )

        prompt = (
            f"Business: {context.business_name}\n"
            f"User Request: {agent_input.instruction}\n"
            f"Calendar Data:\n{json.dumps(cal_data, indent=2)}\n\n"
            "Summarize upcoming events, any detected conflicts, and suggested time slots."
        )
        summary = await self._call_llm(context, user_prompt=prompt)
        if summary is None:
            summary = (
                f"Found {cal_data['event_count']} upcoming event(s) and "
                f"{cal_data['conflict_count']} scheduling conflict(s) in LifeOS calendar. "
                "(Google Calendar external sync is scheduled for Phase 6.)"
            )

        proposals: list[AgentProposedAction] = []
        if wants_booking:
            proposals.append(
                AgentProposedAction(
                    action_type="book_appointment",
                    title="Approve calendar schedule change",
                    description="Booking or rescheduling external calendar events requires explicit user approval.",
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
            data=cal_data,
            proposed_actions=proposals,
            approval_required=bool(proposals),
        )
