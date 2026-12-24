from datetime import datetime, timezone
from decimal import Decimal
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import requires_user_approval
from app.integrations.gmail_service import list_messages as list_gmail_messages
from app.integrations.google_calendar_service import list_calendar_events
from app.models.crm_bi import BusinessActivity, Customer, CustomerInteraction
from app.models.governance import ApprovalRequest, ConnectedIntegration
from app.models.user import Business, User
from app.models.workspace import CalendarEvent, Reminder, Task
from app.schemas.dashboard import (
    ApprovalPreview,
    AssistantMessageResponse,
    BusinessActivitySummary,
    DashboardOverviewResponse,
    EmailItem,
    FollowUpItem,
    MeetingItem,
    MetricItem,
    PlannedStep,
    RecommendationItem,
    ReminderCreateRequest,
    ReminderItem,
    ReminderUpdateRequest,
    TaskCreateRequest,
    TaskItem,
    TaskUpdateRequest,
)


def _ensure_utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def _build_greeting(full_name: str) -> str:
    first_name = full_name.strip().split(" ")[0] if full_name.strip() else "Executive"
    hour = datetime.now().hour
    if hour < 12:
        return f"Good morning, {first_name}."
    if hour < 17:
        return f"Good afternoon, {first_name}."
    return f"Good evening, {first_name}."


_PRIORITY_ORDER = {"critical": 0, "high": 1, "normal": 2, "medium": 2, "low": 3}


def _task_to_schema(task: Task) -> TaskItem:
    priority = (
        task.priority
        if task.priority in ("critical", "high", "normal", "medium", "low")
        else "normal"
    )
    now = datetime.now(timezone.utc)
    due_at_utc = _ensure_utc(task.due_at) if task.due_at is not None else None
    is_overdue = bool(not task.completed and due_at_utc is not None and due_at_utc < now)
    return TaskItem(
        id=str(task.id),
        title=task.title,
        description=task.description,
        due_label=task.due_label,
        due_at=due_at_utc.isoformat() if due_at_utc is not None else None,
        priority=priority,  # type: ignore[arg-type]
        category=task.category,
        completed=task.completed,
        is_overdue=is_overdue,
        created_at=_ensure_utc(task.created_at).isoformat() if task.created_at else None,
        completed_at=_ensure_utc(task.completed_at).isoformat() if task.completed_at else None,
    )


def list_business_tasks(
    db: Session,
    business_id: UUID,
    *,
    status_filter: str = "all",
    search: str | None = None,
    sort_by: str = "created",
) -> list[TaskItem]:
    rows = db.execute(
        select(Task)
        .where(Task.business_id == business_id)
        .order_by(Task.completed.asc(), Task.created_at.desc())
    ).scalars().all()
    items = [_task_to_schema(t) for t in rows]

    if status_filter == "pending":
        items = [t for t in items if not t.completed]
    elif status_filter == "completed":
        items = [t for t in items if t.completed]
    elif status_filter == "overdue":
        items = [t for t in items if t.is_overdue]

    if search and search.strip():
        q = search.strip().lower()
        items = [
            t
            for t in items
            if q in t.title.lower()
            or (t.description and q in t.description.lower())
            or q in t.category.lower()
        ]

    if sort_by == "priority":
        items.sort(key=lambda t: (t.completed, _PRIORITY_ORDER.get(t.priority, 2)))
    elif sort_by == "due_date":
        items.sort(
            key=lambda t: (
                t.completed,
                t.due_at is None,
                t.due_at or "9999-12-31T23:59:59+00:00",
            )
        )

    return items


def _format_currency(amount: Decimal, currency: str = "USD") -> str:
    symbol = "$" if currency.upper() == "USD" else f"{currency.upper()} "
    val = float(amount)
    if abs(val) >= 1000 and val == int(val):
        return f"{symbol}{int(val):,}"
    return f"{symbol}{val:,.2f}".rstrip("0").rstrip(".")


def _format_compact_currency(amount: Decimal, currency: str = "USD") -> str:
    symbol = "$" if currency.upper() == "USD" else f"{currency.upper()} "
    val = float(amount)
    if abs(val) >= 1_000_000:
        return f"{symbol}{val / 1_000_000:.1f}M"
    if abs(val) >= 1_000:
        return f"{symbol}{val / 1_000:.1f}K"
    return f"{symbol}{val:,.0f}"


def _is_integration_connected(
    db: Session, user_id: UUID, business_id: UUID, provider: str
) -> bool:
    row = db.execute(
        select(ConnectedIntegration).where(
            ConnectedIntegration.user_id == user_id,
            ConnectedIntegration.business_id == business_id,
            ConnectedIntegration.provider == provider,
            ConnectedIntegration.status == "connected",
        )
    ).scalar_one_or_none()
    return row is not None


async def get_dashboard_overview(
    db: Session, user: User, business: Business
) -> DashboardOverviewResponse:
    tasks = list_business_tasks(db, business.id)
    open_tasks = [t for t in tasks if not t.completed]

    # 1. Meetings: live Google Calendar if connected, else local CalendarEvent rows
    meetings: list[MeetingItem] = []
    cal_connected = _is_integration_connected(db, user.id, business.id, "google_calendar")
    fetched_live_cal = False
    if cal_connected:
        try:
            cal_res = await list_calendar_events(
                db,
                user_id=user.id,
                business_id=business.id,
                today_only=True,
                max_results=8,
            )
            fetched_live_cal = True
            for ev in cal_res.events:
                time_range = (
                    "All day"
                    if ev.all_day
                    else f"{ev.start_time.strftime('%H:%M')} – {ev.end_time.strftime('%H:%M')}"
                )
                meetings.append(
                    MeetingItem(
                        id=ev.id,
                        title=ev.title,
                        time_range=time_range,
                        participants=[a.display_name or a.email for a in ev.attendees],
                        location=ev.location or "Google Calendar",
                        status="conflict" if ev.has_conflict else "confirmed",
                        brief=(
                            "Overlapping Google Calendar event detected"
                            if ev.has_conflict
                            else "Synced from Google Calendar"
                        ),
                    )
                )
        except Exception:
            fetched_live_cal = False

    if not fetched_live_cal:
        local_events = db.execute(
            select(CalendarEvent)
            .where(CalendarEvent.business_id == business.id)
            .order_by(CalendarEvent.start_at.asc())
            .limit(8)
        ).scalars().all()
        for ev in local_events:
            meetings.append(
                MeetingItem(
                    id=str(ev.id),
                    title=ev.title,
                    time_range=f"{ev.start_at.strftime('%H:%M')} – {ev.end_at.strftime('%H:%M')}",
                    participants=ev.participants or [],
                    location=ev.location or "Calendar",
                    status="conflict" if ev.status == "conflict" else "confirmed",
                    brief=ev.description or "Scheduled in workspace calendar",
                )
            )

    # 2. Emails: live Gmail if connected, otherwise empty
    emails: list[EmailItem] = []
    gmail_connected = _is_integration_connected(db, user.id, business.id, "gmail")
    if gmail_connected:
        try:
            gmail_res = await list_gmail_messages(
                db,
                user_id=user.id,
                business_id=business.id,
                max_results=5,
                unread_only=False,
            )
            for msg in gmail_res.messages:
                emails.append(
                    EmailItem(
                        id=msg.id,
                        sender=msg.sender or "Unknown sender",
                        sender_role="Gmail",
                        subject=msg.subject or "(No subject)",
                        summary=msg.snippet or "",
                        received_at=msg.date or "Recent",
                        urgency="important" if msg.unread else "normal",
                        requires_reply=msg.unread,
                    )
                )
        except Exception:
            emails = []

    # 3. Customer follow-ups from Customer + CustomerInteraction
    customers = db.execute(
        select(Customer)
        .where(Customer.business_id == business.id, Customer.status == "active")
        .order_by(Customer.updated_at.desc())
        .limit(10)
    ).scalars().all()

    followups: list[FollowUpItem] = []
    for cust in customers:
        latest_interaction = db.execute(
            select(CustomerInteraction)
            .where(
                CustomerInteraction.customer_id == cust.id,
                CustomerInteraction.business_id == business.id,
            )
            .order_by(CustomerInteraction.occurred_at.desc())
            .limit(1)
        ).scalar_one_or_none()

        if latest_interaction is not None:
            followups.append(
                FollowUpItem(
                    id=str(cust.id),
                    customer_name=cust.name,
                    company=cust.company or cust.email or "Customer",
                    stage=cust.stage,
                    last_contact=latest_interaction.occurred_at.strftime("%b %d"),
                    next_step=latest_interaction.next_step or latest_interaction.summary,
                    owner_agent="CRM Agent",
                )
            )
        elif cust.stage.lower() not in ("closed won", "closed lost"):
            followups.append(
                FollowUpItem(
                    id=str(cust.id),
                    customer_name=cust.name,
                    company=cust.company or cust.email or "Customer",
                    stage=cust.stage,
                    last_contact="No interactions",
                    next_step=cust.notes or "Log initial customer touchpoint",
                    owner_agent="CRM Agent",
                )
            )
        if len(followups) >= 5:
            break

    # 4. Business activity from BusinessActivity
    activities = db.execute(
        select(BusinessActivity)
        .where(BusinessActivity.business_id == business.id)
        .order_by(BusinessActivity.recorded_at.desc())
        .limit(50)
    ).scalars().all()

    revenue_total = Decimal("0")
    expense_total = Decimal("0")
    currency = activities[0].currency if activities else "USD"
    for act in activities:
        if act.amount is None or act.currency != currency:
            continue
        kind = act.activity_type.lower()
        if kind in ("revenue", "income", "sale", "invoice", "payment"):
            revenue_total += act.amount
        elif kind in ("expense", "cost", "payout", "bill"):
            expense_total += act.amount

    has_financials = len(activities) > 0 and (revenue_total > 0 or expense_total > 0)
    if revenue_total > 0:
        margin_pct = ((revenue_total - expense_total) / revenue_total) * Decimal("100")
        net_margin_str = f"{margin_pct:.1f}%"
    else:
        net_margin_str = "—"

    business_activity = BusinessActivitySummary(
        revenue_mtd=_format_currency(revenue_total, currency) if has_financials else "$0",
        expenses_mtd=_format_currency(expense_total, currency) if has_financials else "$0",
        net_margin=net_margin_str,
        active_leads=len(customers),
        team_focus=(
            activities[0].title if activities else "No business activity recorded yet"
        ),
        highlights=[
            f"{act.title}"
            + (f" ({_format_currency(act.amount, act.currency)})" if act.amount is not None else "")
            for act in activities[:3]
        ],
    )

    # 5. Pending approvals & reminders
    pending_approvals = db.execute(
        select(ApprovalRequest)
        .where(
            ApprovalRequest.business_id == business.id,
            ApprovalRequest.user_id == user.id,
            ApprovalRequest.status == "pending",
        )
        .order_by(ApprovalRequest.created_at.desc())
    ).scalars().all()

    pending_reminders = db.execute(
        select(Reminder)
        .where(
            Reminder.business_id == business.id,
            Reminder.user_id == user.id,
            Reminder.status == "pending",
        )
        .order_by(Reminder.remind_at.asc())
    ).scalars().all()

    # 6. Data-driven recommendations (no invented records)
    recommendations: list[RecommendationItem] = []
    if pending_approvals:
        first_app = pending_approvals[0]
        recommendations.append(
            RecommendationItem(
                id=f"app-{first_app.id}",
                title=f"{len(pending_approvals)} pending approval(s): {first_app.action_type}",
                rationale=first_app.summary,
                suggested_agent=first_app.agent_name,
                requires_approval=True,
                action_prompt="Review my pending approval requests.",
            )
        )
    if pending_reminders:
        rem = pending_reminders[0]
        recommendations.append(
            RecommendationItem(
                id=f"rem-{rem.id}",
                title=f"Reminder: {rem.title}",
                rationale=f"Scheduled for {rem.remind_at.strftime('%b %d, %H:%M UTC')}.",
                suggested_agent="Executive Assistant Agent",
                requires_approval=False,
                action_prompt=f"Help me complete my reminder: {rem.title}",
            )
        )
    conflict_meetings = [m for m in meetings if m.status == "conflict"]
    if conflict_meetings:
        cm = conflict_meetings[0]
        recommendations.append(
            RecommendationItem(
                id=f"mtg-{cm.id}",
                title=f"Resolve calendar conflict: {cm.title}",
                rationale=f"Overlapping schedule detected during {cm.time_range}.",
                suggested_agent="Calendar Agent",
                requires_approval=True,
                action_prompt=f"Suggest an alternative time for {cm.title}.",
            )
        )
    high_tasks = [t for t in open_tasks if t.priority == "high"]
    if high_tasks:
        top_task = high_tasks[0]
        recommendations.append(
            RecommendationItem(
                id=f"task-{top_task.id}",
                title=f"High-priority task: {top_task.title}",
                rationale=f"Due {top_task.due_label} in {top_task.category}.",
                suggested_agent="Executive Assistant Agent",
                requires_approval=False,
                action_prompt=f"Help me plan and execute: {top_task.title}",
            )
        )
    unread_emails = [e for e in emails if e.requires_reply]
    if unread_emails:
        top_email = unread_emails[0]
        recommendations.append(
            RecommendationItem(
                id=f"mail-{top_email.id}",
                title=f"Unread email from {top_email.sender}",
                rationale=top_email.subject,
                suggested_agent="Communication Agent",
                requires_approval=False,
                action_prompt="Summarize my unread emails and highlight any requiring replies.",
            )
        )

    conflict_count = len(conflict_meetings)
    unread_count = len(unread_emails)
    summary_parts = [
        f"{len(open_tasks)} open task{'s' if len(open_tasks) != 1 else ''} in {business.name}",
        f"{len(meetings)} meeting{'s' if len(meetings) != 1 else ''}"
        + (f" ({conflict_count} conflict{'s' if conflict_count != 1 else ''})" if conflict_count else ""),
        f"{unread_count} unread email{'s' if unread_count != 1 else ''}"
        if gmail_connected
        else "Gmail not connected",
    ]
    if pending_approvals:
        summary_parts.append(f"{len(pending_approvals)} pending approval{'s' if len(pending_approvals) != 1 else ''}")
    if pending_reminders:
        summary_parts.append(f"{len(pending_reminders)} reminder{'s' if len(pending_reminders) != 1 else ''}")

    return DashboardOverviewResponse(
        greeting=_build_greeting(user.full_name),
        date_label=datetime.now().strftime("%A, %b %d"),
        business_id=str(business.id),
        workspace_name=business.name,
        executive_summary=" · ".join(summary_parts) + ".",
        metrics=[
            MetricItem(
                id="open-tasks",
                label="Open tasks",
                value=str(len(open_tasks)),
                delta=f"{len(high_tasks)} high priority",
                note="Stored in MySQL 8",
                trend="neutral",
            ),
            MetricItem(
                id="meetings",
                label="Today's meetings",
                value=str(len(meetings)),
                delta=f"{conflict_count} conflict{'s' if conflict_count != 1 else ''}"
                if cal_connected or meetings
                else "Not connected",
                note=meetings[0].time_range if meetings else "No meetings scheduled",
                trend="neutral",
            ),
            MetricItem(
                id="emails",
                label="Unread emails",
                value=str(unread_count),
                delta=f"{len(emails)} recent" if gmail_connected else "Not connected",
                note="Synced via Gmail" if gmail_connected else "Connect Gmail in Integrations",
                trend="up" if unread_count > 0 else "neutral",
            ),
            MetricItem(
                id="pulse",
                label="Recorded revenue",
                value=_format_compact_currency(revenue_total, currency) if has_financials else "—",
                delta=f"Margin {net_margin_str}" if has_financials else "No records",
                note=f"{len(activities)} business record{'s' if len(activities) != 1 else ''}"
                if activities
                else "No business activity recorded",
                trend="up" if revenue_total > 0 else "neutral",
            ),
        ],
        meetings=meetings,
        tasks=tasks,
        important_emails=emails,
        customer_followups=followups,
        business_activity=business_activity,
        recommendations=recommendations,
        suggested_prompts=[
            "Prepare my daily briefing.",
            "What should I prioritize today?",
            "Summarize my important emails.",
            "Schedule a meeting with a customer.",
            "Show pending customer follow-ups.",
        ],
    )


def toggle_task(
    db: Session,
    business_id: UUID,
    task_id: UUID,
    completed: bool,
    user_id: UUID | None = None,
) -> TaskItem | None:
    stmt = select(Task).where(Task.id == task_id, Task.business_id == business_id)
    if user_id is not None:
        stmt = stmt.where(Task.user_id == user_id)
    task = db.execute(stmt).scalar_one_or_none()
    if task is None:
        return None
    task.completed = completed
    task.completed_at = datetime.now(timezone.utc) if completed else None
    db.commit()
    db.refresh(task)
    return _task_to_schema(task)


def create_task(
    db: Session,
    user_id: UUID,
    business_id: UUID,
    payload: TaskCreateRequest,
) -> TaskItem:
    due_at_utc = _ensure_utc(payload.due_at) if payload.due_at is not None else None
    due_label = payload.due_label.strip() if payload.due_label else "Today"
    if due_at_utc is not None and (not payload.due_label or payload.due_label == "Today"):
        due_label = due_at_utc.strftime("%b %d, %H:%M UTC")

    task = Task(
        user_id=user_id,
        business_id=business_id,
        title=payload.title.strip(),
        description=payload.description.strip() if payload.description else None,
        due_at=due_at_utc,
        due_label=due_label,
        priority=payload.priority,
        category=payload.category.strip() if payload.category else "Executive",
        completed=False,
    )
    db.add(task)
    db.commit()
    db.refresh(task)
    return _task_to_schema(task)


def update_task(
    db: Session,
    business_id: UUID,
    user_id: UUID,
    task_id: UUID,
    payload: TaskUpdateRequest,
) -> TaskItem | None:
    task = db.execute(
        select(Task).where(
            Task.id == task_id,
            Task.business_id == business_id,
            Task.user_id == user_id,
        )
    ).scalar_one_or_none()
    if task is None:
        return None

    if payload.title is not None:
        task.title = payload.title.strip()
    if payload.description is not None:
        task.description = payload.description.strip() or None
    if payload.priority is not None:
        task.priority = payload.priority
    if payload.category is not None:
        task.category = payload.category.strip() or "Executive"
    if payload.clear_due_at:
        task.due_at = None
        task.due_label = payload.due_label.strip() if payload.due_label else "No due date"
    elif payload.due_at is not None:
        due_at_utc = _ensure_utc(payload.due_at)
        task.due_at = due_at_utc
        task.due_label = (
            payload.due_label.strip()
            if payload.due_label is not None
            else due_at_utc.strftime("%b %d, %H:%M UTC")
        )
    elif payload.due_label is not None:
        task.due_label = payload.due_label.strip()

    if payload.completed is not None:
        task.completed = payload.completed
        task.completed_at = datetime.now(timezone.utc) if payload.completed else None

    db.commit()
    db.refresh(task)
    return _task_to_schema(task)


def delete_task(db: Session, business_id: UUID, user_id: UUID, task_id: UUID) -> bool:
    task = db.execute(
        select(Task).where(
            Task.id == task_id,
            Task.business_id == business_id,
            Task.user_id == user_id,
        )
    ).scalar_one_or_none()
    if task is None:
        return False
    db.delete(task)
    db.commit()
    return True


def _reminder_to_schema(reminder: Reminder) -> ReminderItem:
    now = datetime.now(timezone.utc)
    remind_utc = _ensure_utc(reminder.remind_at)
    status = reminder.status if reminder.status in ("pending", "completed", "dismissed") else "pending"
    is_due = bool(status == "pending" and remind_utc <= now)
    return ReminderItem(
        id=str(reminder.id),
        title=reminder.title,
        remind_at=remind_utc.isoformat(),
        status=status,  # type: ignore[arg-type]
        task_id=str(reminder.task_id) if reminder.task_id else None,
        is_due=is_due,
        created_at=_ensure_utc(reminder.created_at).isoformat() if reminder.created_at else None,
    )


def list_reminders(
    db: Session,
    user_id: UUID,
    business_id: UUID,
    *,
    status_filter: str = "all",
) -> list[ReminderItem]:
    rows = db.execute(
        select(Reminder)
        .where(Reminder.business_id == business_id, Reminder.user_id == user_id)
        .order_by(Reminder.remind_at.asc())
    ).scalars().all()
    items = [_reminder_to_schema(r) for r in rows]

    if status_filter == "upcoming":
        items = [r for r in items if r.status == "pending" and not r.is_due]
    elif status_filter == "due":
        items = [r for r in items if r.status == "pending" and r.is_due]
    elif status_filter == "completed":
        items = [r for r in items if r.status == "completed"]
    elif status_filter == "dismissed":
        items = [r for r in items if r.status == "dismissed"]

    return items


def create_reminder(
    db: Session,
    user_id: UUID,
    business_id: UUID,
    payload: ReminderCreateRequest,
) -> ReminderItem:
    task_uuid: UUID | None = None
    if payload.task_id:
        try:
            candidate_uuid = UUID(payload.task_id)
        except ValueError:
            candidate_uuid = None
        if candidate_uuid is not None:
            linked_task = db.execute(
                select(Task).where(Task.id == candidate_uuid, Task.business_id == business_id)
            ).scalar_one_or_none()
            if linked_task is not None:
                task_uuid = linked_task.id

    record = Reminder(
        user_id=user_id,
        business_id=business_id,
        task_id=task_uuid,
        title=payload.title.strip(),
        remind_at=_ensure_utc(payload.remind_at),
        status="pending",
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return _reminder_to_schema(record)


def update_reminder(
    db: Session,
    user_id: UUID,
    business_id: UUID,
    reminder_id: UUID,
    payload: ReminderUpdateRequest,
) -> ReminderItem | None:
    record = db.execute(
        select(Reminder).where(
            Reminder.id == reminder_id,
            Reminder.business_id == business_id,
            Reminder.user_id == user_id,
        )
    ).scalar_one_or_none()
    if record is None:
        return None

    if payload.title is not None:
        record.title = payload.title.strip()
    if payload.remind_at is not None:
        record.remind_at = _ensure_utc(payload.remind_at)
    if payload.status is not None:
        record.status = payload.status
    if payload.task_id is not None:
        if payload.task_id == "":
            record.task_id = None
        else:
            try:
                candidate = UUID(payload.task_id)
                linked = db.execute(
                    select(Task).where(Task.id == candidate, Task.business_id == business_id)
                ).scalar_one_or_none()
                if linked is not None:
                    record.task_id = linked.id
            except ValueError:
                pass

    db.commit()
    db.refresh(record)
    return _reminder_to_schema(record)


def delete_reminder(
    db: Session,
    user_id: UUID,
    business_id: UUID,
    reminder_id: UUID,
) -> bool:
    record = db.execute(
        select(Reminder).where(
            Reminder.id == reminder_id,
            Reminder.business_id == business_id,
            Reminder.user_id == user_id,
        )
    ).scalar_one_or_none()
    if record is None:
        return False
    db.delete(record)
    db.commit()
    return True


def preview_assistant_response(message: str) -> AssistantMessageResponse:
    """Phase 2 deterministic routing preview before Phase 3/4 LLM + LangGraph."""
    lowered = message.lower()

    if "briefing" in lowered or "tomorrow" in lowered or "prepare" in lowered:
        return AssistantMessageResponse(
            reply=(
                "Daily Briefing Preview: You have 3 meetings today (with 1 conflict at 4:00 PM), "
                "open priority tasks in your workspace, and 1 urgent email from Elena Vance at Northstar Logistics. "
                "I recommend resolving the 4:00 PM overlap and reviewing the 35-seat expansion quote before 3:00 PM."
            ),
            detected_intent="daily_briefing",
            routed_agents=[
                "Calendar Agent",
                "Executive Assistant Agent",
                "Communication Agent",
                "CRM Agent",
            ],
            plan=[
                PlannedStep(step=1, agent="Calendar Agent", action="Check today's meetings and flag conflicts"),
                PlannedStep(step=2, agent="Executive Assistant Agent", action="Rank open high-priority tasks"),
                PlannedStep(step=3, agent="Communication Agent", action="Surface urgent unread emails"),
                PlannedStep(step=4, agent="CRM Agent", action="Collect pending customer follow-ups"),
            ],
            approval=ApprovalPreview(required=False),
        )

    if "email" in lowered or "inbox" in lowered or "reply" in lowered:
        action_type = "send_email" if "send" in lowered or "reply" in lowered else None
        needs_approval = requires_user_approval(action_type) if action_type else False
        return AssistantMessageResponse(
            reply=(
                "Inbox Summary Preview: 1 urgent email from Elena Vance (Northstar Logistics) requesting "
                "updated 35-seat enterprise pricing before 3:00 PM, and 1 important email from Marcus Sterling "
                "(Horizon Ventures) requesting ARR and cashflow figures for Thursday's board sync."
            ),
            detected_intent="email_triage",
            routed_agents=["Communication Agent", "CRM Agent"],
            plan=[
                PlannedStep(step=1, agent="Communication Agent", action="Classify inbox urgency and extract asks"),
                PlannedStep(step=2, agent="CRM Agent", action="Attach Northstar account context"),
            ],
            approval=ApprovalPreview(
                required=needs_approval,
                action_type=action_type,
                summary="External email sending is approval-gated and will require your confirmation." if needs_approval else None,
            ),
        )

    if "schedule" in lowered or "meeting" in lowered or "calendar" in lowered:
        return AssistantMessageResponse(
            reply=(
                "Calendar Preview: You have an open slot tomorrow between 10:30 AM and 12:00 PM. "
                "Before booking or rescheduling any external invite, LifeOS will present the exact invite details for your approval."
            ),
            detected_intent="calendar_scheduling",
            routed_agents=["Calendar Agent", "CRM Agent"],
            plan=[
                PlannedStep(step=1, agent="Calendar Agent", action="Scan availability and detect conflicts"),
                PlannedStep(step=2, agent="Calendar Agent", action="Prepare invite draft for user approval"),
            ],
            approval=ApprovalPreview(
                required=True,
                action_type="book_appointment",
                summary="Booking or rescheduling customer meetings requires explicit user approval.",
            ),
        )

    if "follow-up" in lowered or "follow up" in lowered or "customer" in lowered or "lead" in lowered:
        return AssistantMessageResponse(
            reply=(
                "Customer Follow-Up Preview: 3 accounts need attention — Northstar Logistics (revised 35-seat quote), "
                "Kestrel Health (schedule 25-min walkthrough), and Apex Manufacturing (share security compliance packet)."
            ),
            detected_intent="crm_followups",
            routed_agents=["CRM Agent", "Communication Agent"],
            plan=[
                PlannedStep(step=1, agent="CRM Agent", action="Retrieve open deals and last-contact timestamps"),
                PlannedStep(step=2, agent="Communication Agent", action="Prepare recommended follow-up drafts"),
            ],
            approval=ApprovalPreview(required=False),
        )

    if "prioritize" in lowered or "task" in lowered:
        return AssistantMessageResponse(
            reply=(
                "Priority Plan Preview: 1) Approve the Northstar Logistics Q1 enterprise proposal (due 2:00 PM), "
                "2) Review the vendor SLA before 4:30 PM, and 3) Prepare talking points for tomorrow's investor sync."
            ),
            detected_intent="task_prioritization",
            routed_agents=["Executive Assistant Agent", "Business Intelligence Agent"],
            plan=[
                PlannedStep(step=1, agent="Executive Assistant Agent", action="Score tasks by deadline and revenue impact"),
                PlannedStep(step=2, agent="Business Intelligence Agent", action="Weight items against Q1 revenue goals"),
            ],
            approval=ApprovalPreview(required=False),
        )

    return AssistantMessageResponse(
        reply=(
            f"Preview received: \"{message.strip()}\". "
            "In Phases 3–5, the LangGraph orchestrator will route this across specialized agents using Gemini/OpenRouter "
            "and enforce approval gates on sensitive actions."
        ),
        detected_intent="general_executive_query",
        routed_agents=["Executive Assistant Agent"],
        plan=[
            PlannedStep(step=1, agent="Executive Assistant Agent", action="Parse intent and prepare execution plan"),
        ],
        approval=ApprovalPreview(required=False),
    )
