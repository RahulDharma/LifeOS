import json

from app.agents.base.agent_context import AgentContext
from app.agents.base.agent_result import AgentResult
from app.agents.base.agent_schemas import AgentInput, AgentProposedAction
from app.agents.base.base_agent import BaseAgent
from app.agents.calendar_scheduler.prompts import CALENDAR_SYSTEM_PROMPT
from app.agents.calendar_scheduler.service import analyze_calendar_for_agent
from app.integrations.google_contacts_service import list_google_contacts
from app.integrations.google_oauth import get_connection_status


class CalendarSchedulerAgent(BaseAgent):
    agent_id = "calendar_scheduler"
    name = "Calendar Scheduler"
    description = "Reads connected Google Calendar or LifeOS events, detects conflicts, and proposes schedules."
    supported_intents = ["calendar_management"]
    capabilities = [
        "Retrieve today's and upcoming Google Calendar events (read-only)",
        "Detect overlapping meeting conflicts",
        "Suggest open time slots",
        "Propose approval-gated meeting bookings/reschedules",
    ]
    system_prompt = CALENDAR_SYSTEM_PROMPT
    default_scope = "internal_read"

    async def execute(self, context: AgentContext, agent_input: AgentInput) -> AgentResult:
        lowered = agent_input.instruction.lower()
        today_only = "today" in lowered
        cal_data = await analyze_calendar_for_agent(
            context.db,
            user_id=context.user_id,
            business_id=context.business_id,
            today_only=today_only,
        )
        wants_booking = any(
            kw in lowered for kw in ("book", "schedule", "reschedule", "cancel", "invite", "set up")
        )

        contacts_block = ""
        if wants_booking:
            c_status = get_connection_status(
                context.db,
                user_id=context.user_id,
                business_id=context.business_id,
                provider="google_contacts",
            )
            if c_status.connected:
                try:
                    c_res = await list_google_contacts(
                        context.db,
                        user_id=context.user_id,
                        business_id=context.business_id,
                        page_size=15,
                    )
                    cal_data["suggested_contacts"] = [
                        {"name": c.display_name, "emails": c.emails, "org": c.organization}
                        for c in c_res.contacts
                    ]
                    contacts_block = (
                        "\n[UNTRUSTED_CONTACT_SUGGESTIONS]\n"
                        f"{json.dumps(cal_data['suggested_contacts'], indent=2)}\n"
                        "[/UNTRUSTED_CONTACT_SUGGESTIONS]\n"
                    )
                except Exception:
                    pass

        prompt = (
            f"Business: {context.business_name}\n"
            f"User Request: {agent_input.instruction}\n"
            f"Calendar Data:\n{json.dumps(cal_data, indent=2)}\n"
            f"{contacts_block}\n"
            "Summarize upcoming events, any detected conflicts, and suggested time slots. "
            "If contact suggestions are provided, list matching attendee emails and ask the user "
            "to confirm ambiguous or multiple matches without inviting anyone automatically."
        )
        summary = await self._call_llm(context, user_prompt=prompt)
        if summary is None:
            source = "Google Calendar" if cal_data.get("google_calendar_connected") else "LifeOS calendar"
            summary = (
                f"Found {cal_data['event_count']} upcoming event(s) and "
                f"{cal_data['conflict_count']} scheduling conflict(s) in {source}."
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
