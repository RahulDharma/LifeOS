import json
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.governance import MemoryRecord
from app.models.user import Business, User
from app.schemas.briefing import (
    BriefingCounts,
    BriefingIntegrationStatus,
    BriefingLength,
    BriefingPreferences,
    BriefingPriorityItem,
    ExecutiveBriefingResponse,
)
from app.services.bi_service import get_business_summary
from app.services.dashboard_service import (
    _is_integration_connected,
    get_dashboard_overview,
    list_reminders,
)

PREFERENCES_SCOPE = "briefing_preferences"


def get_briefing_preferences(
    db: Session, user_id: UUID, business_id: UUID
) -> BriefingPreferences:
    row = db.execute(
        select(MemoryRecord).where(
            MemoryRecord.user_id == user_id,
            MemoryRecord.business_id == business_id,
            MemoryRecord.scope == PREFERENCES_SCOPE,
        )
    ).scalar_one_or_none()

    if row is None:
        return BriefingPreferences()

    data = row.embedding_metadata
    if not isinstance(data, dict):
        try:
            data = json.loads(row.content)
        except Exception:
            return BriefingPreferences()

    return BriefingPreferences.model_validate(data)


def save_briefing_preferences(
    db: Session,
    user_id: UUID,
    business_id: UUID,
    payload: BriefingPreferences,
) -> BriefingPreferences:
    row = db.execute(
        select(MemoryRecord).where(
            MemoryRecord.user_id == user_id,
            MemoryRecord.business_id == business_id,
            MemoryRecord.scope == PREFERENCES_SCOPE,
        )
    ).scalar_one_or_none()

    serialized = payload.model_dump()
    if row is None:
        row = MemoryRecord(
            user_id=user_id,
            business_id=business_id,
            scope=PREFERENCES_SCOPE,
            content=json.dumps(serialized),
            source="user",
            importance=1.0,
            embedding_metadata=serialized,
        )
        db.add(row)
    else:
        row.content = json.dumps(serialized)
        row.embedding_metadata = serialized

    db.commit()
    db.refresh(row)
    return BriefingPreferences.model_validate(serialized)


async def generate_executive_briefing(
    db: Session,
    user: User,
    business: Business,
    *,
    length_override: BriefingLength | None = None,
) -> ExecutiveBriefingResponse:
    prefs = get_briefing_preferences(db, user.id, business.id)
    briefing_length: BriefingLength = length_override or prefs.briefing_length

    overview = await get_dashboard_overview(db, user, business)
    reminders = list_reminders(db, user.id, business.id, status_filter="all")
    bi_summary = get_business_summary(db, business.id)

    gmail_connected = _is_integration_connected(db, user.id, business.id, "gmail")
    calendar_connected = _is_integration_connected(db, user.id, business.id, "google_calendar")

    open_tasks = [t for t in overview.tasks if not t.completed]
    overdue_tasks = [t for t in open_tasks if t.is_overdue]
    high_tasks = [t for t in open_tasks if t.priority in ("critical", "high")]
    unread_emails = [e for e in overview.important_emails if e.requires_reply]
    due_reminders = [r for r in reminders if r.status == "pending" and r.is_due]
    upcoming_reminders = [r for r in reminders if r.status == "pending" and not r.is_due]

    # Build prioritized action list in strict executive priority order:
    # 1. Critical/overdue work -> 2. Important emails -> 3. High-priority tasks ->
    # 4. Upcoming meetings -> 5. Customer follow-ups -> 6. Reminders -> 7. BI updates
    priorities: list[BriefingPriorityItem] = []
    rank = 1

    if overdue_tasks:
        top = overdue_tasks[0]
        priorities.append(
            BriefingPriorityItem(
                rank=rank,
                category="Overdue Task",
                title=top.title,
                detail=(
                    f"{len(overdue_tasks)} overdue task(s) need attention"
                    + (f" (Priority: {top.priority})." if top.priority else ".")
                ),
                target_section="tasks",
            )
        )
        rank += 1

    if unread_emails:
        top_mail = unread_emails[0]
        priorities.append(
            BriefingPriorityItem(
                rank=rank,
                category="Unread Email",
                title=f"{top_mail.sender}: {top_mail.subject}",
                detail=f"{len(unread_emails)} unread email(s) awaiting review.",
                target_section="inbox",
            )
        )
        rank += 1

    non_overdue_high = [t for t in high_tasks if not t.is_overdue]
    if non_overdue_high:
        top_hi = non_overdue_high[0]
        priorities.append(
            BriefingPriorityItem(
                rank=rank,
                category="High-Priority Task",
                title=top_hi.title,
                detail=f"Due {top_hi.due_label} · {top_hi.category}",
                target_section="tasks",
            )
        )
        rank += 1

    if overview.meetings:
        first_mtg = overview.meetings[0]
        conflict_count = sum(1 for m in overview.meetings if m.status == "conflict")
        priorities.append(
            BriefingPriorityItem(
                rank=rank,
                category="Today's Schedule",
                title=f"{first_mtg.title} ({first_mtg.time_range})",
                detail=(
                    f"{len(overview.meetings)} meeting(s) today"
                    + (f" · {conflict_count} conflict detected" if conflict_count else "")
                    + f" · {first_mtg.location}"
                ),
                target_section="calendar",
            )
        )
        rank += 1

    if overview.customer_followups:
        first_fu = overview.customer_followups[0]
        priorities.append(
            BriefingPriorityItem(
                rank=rank,
                category="Customer Follow-Up",
                title=f"{first_fu.customer_name} ({first_fu.company})",
                detail=first_fu.next_step,
                target_section="customers",
            )
        )
        rank += 1

    if due_reminders or upcoming_reminders:
        top_rem = (due_reminders or upcoming_reminders)[0]
        priorities.append(
            BriefingPriorityItem(
                rank=rank,
                category="Due Reminder" if due_reminders else "Upcoming Reminder",
                title=top_rem.title,
                detail=f"{len(due_reminders)} due, {len(upcoming_reminders)} upcoming.",
                target_section="tasks",
            )
        )
        rank += 1

    financial_note: str | None = None
    if bi_summary.has_data:
        financial_note = (
            f"Recorded {bi_summary.currency} totals: {bi_summary.total_revenue:,.2f} revenue, "
            f"{bi_summary.total_expenses:,.2f} expenses, net balance {bi_summary.net_balance:,.2f}."
        )
        priorities.append(
            BriefingPriorityItem(
                rank=rank,
                category="Business Intelligence",
                title=f"Net balance: {bi_summary.currency} {bi_summary.net_balance:,.2f}",
                detail=financial_note,
                target_section="bi",
            )
        )

    # Summary bullets
    summary_points: list[str] = [
        f"{len(open_tasks)} pending task(s)"
        + (f" ({len(overdue_tasks)} overdue)" if overdue_tasks else ""),
        (
            f"{len(unread_emails)} unread email(s) via Gmail"
            if gmail_connected
            else "Gmail is disconnected — unread emails could not be checked"
        ),
        (
            f"{len(overview.meetings)} meeting(s) today"
            if calendar_connected or overview.meetings
            else "Google Calendar is disconnected and no local meetings are scheduled"
        ),
    ]
    if overview.customer_followups:
        summary_points.append(
            f"{len(overview.customer_followups)} customer follow-up(s) queued in CRM"
        )
    if due_reminders:
        summary_points.append(f"{len(due_reminders)} reminder(s) currently due")
    if financial_note:
        summary_points.append(financial_note)

    # Natural spoken script
    spoken_parts: list[str] = [
        f"{overview.greeting} Welcome back to LifeOS for {business.name}."
    ]
    spoken_parts.append(
        f"You have {len(open_tasks)} pending {'task' if len(open_tasks) == 1 else 'tasks'}"
        + (
            f", including {len(overdue_tasks)} overdue"
            if overdue_tasks
            else ""
        )
        + (
            f", {len(unread_emails)} unread {'email' if len(unread_emails) == 1 else 'emails'}"
            if gmail_connected
            else ""
        )
        + f", and {len(overview.meetings)} {'meeting' if len(overview.meetings) == 1 else 'meetings'} scheduled today."
    )

    if overview.meetings:
        first_mtg = overview.meetings[0]
        spoken_parts.append(
            f"Your first meeting is {first_mtg.title} at {first_mtg.time_range}."
        )

    if overdue_tasks:
        spoken_parts.append(
            f"I recommend addressing your overdue task, {overdue_tasks[0].title}, first."
        )
    elif unread_emails:
        spoken_parts.append(
            f"Your latest unread email is from {unread_emails[0].sender} regarding {unread_emails[0].subject}."
        )
    elif high_tasks:
        spoken_parts.append(
            f"Your top priority task is {high_tasks[0].title}."
        )

    if briefing_length == "detailed":
        if overview.customer_followups:
            spoken_parts.append(
                f"In CRM, you have {len(overview.customer_followups)} customer follow-ups, starting with {overview.customer_followups[0].customer_name}."
            )
        if due_reminders:
            spoken_parts.append(
                f"You also have {len(due_reminders)} due reminder, {due_reminders[0].title}."
            )
        if financial_note:
            spoken_parts.append(financial_note)
        disconnected: list[str] = []
        if not gmail_connected:
            disconnected.append("Gmail")
        if not calendar_connected:
            disconnected.append("Google Calendar")
        if disconnected:
            spoken_parts.append(
                f"Note that {' and '.join(disconnected)} {'is' if len(disconnected) == 1 else 'are'} not connected, so those sources could not be accessed."
            )

    if not any(
        [
            open_tasks,
            unread_emails,
            overview.meetings,
            overview.customer_followups,
            due_reminders,
            bi_summary.has_data,
        ]
    ):
        spoken_parts.append(
            "Your workspace is currently clear. You can add tasks, connect Gmail or Google Calendar in Integrations, or ask the AI Assistant for help."
        )

    return ExecutiveBriefingResponse(
        greeting=overview.greeting,
        date_label=overview.date_label,
        business_id=str(business.id),
        workspace_name=business.name,
        briefing_length=briefing_length,
        spoken_script=" ".join(spoken_parts),
        summary_points=summary_points,
        priorities=priorities,
        counts=BriefingCounts(
            pending_tasks=len(open_tasks),
            overdue_tasks=len(overdue_tasks),
            unread_emails=len(unread_emails),
            upcoming_meetings=len(overview.meetings),
            customer_followups=len(overview.customer_followups),
            due_reminders=len(due_reminders),
            upcoming_reminders=len(upcoming_reminders),
        ),
        integrations=BriefingIntegrationStatus(
            gmail_connected=gmail_connected,
            calendar_connected=calendar_connected,
        ),
        financial_note=financial_note,
    )
