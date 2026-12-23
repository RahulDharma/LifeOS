from datetime import datetime, timezone
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import requires_user_approval
from app.models.user import Business, User
from app.models.workspace import Task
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
    TaskCreateRequest,
    TaskItem,
)


def _build_greeting(full_name: str) -> str:
    first_name = full_name.strip().split(" ")[0] if full_name.strip() else "Executive"
    hour = datetime.now().hour
    if hour < 12:
        return f"Good morning, {first_name}."
    if hour < 17:
        return f"Good afternoon, {first_name}."
    return f"Good evening, {first_name}."


def _task_to_schema(task: Task) -> TaskItem:
    priority = task.priority if task.priority in ("high", "medium", "low") else "medium"
    return TaskItem(
        id=str(task.id),
        title=task.title,
        due_label=task.due_label,
        priority=priority,  # type: ignore[arg-type]
        category=task.category,
        completed=task.completed,
    )


def list_business_tasks(db: Session, business_id: UUID) -> list[TaskItem]:
    rows = db.execute(
        select(Task)
        .where(Task.business_id == business_id)
        .order_by(Task.completed.asc(), Task.created_at.desc())
    ).scalars().all()
    return [_task_to_schema(t) for t in rows]


def get_dashboard_overview(db: Session, user: User, business: Business) -> DashboardOverviewResponse:
    tasks = list_business_tasks(db, business.id)
    open_tasks = [t for t in tasks if not t.completed]

    meetings = [
        MeetingItem(
            id="mtg-1",
            title="Executive Leadership Standup",
            time_range="09:30 – 10:00",
            participants=["Maya Lin (COO)", "David Park (Head of Sales)"],
            location="Google Meet",
            status="confirmed",
            brief="Weekly KPI review, hiring pipeline, and delivery capacity.",
        ),
        MeetingItem(
            id="mtg-2",
            title="Northstar Logistics — Renewal & Expansion",
            time_range="13:00 – 13:45",
            participants=["Elena Vance (VP Ops, Northstar)"],
            location="Zoom",
            status="confirmed",
            brief="Discuss multi-year pricing tier and Q1 rollout timeline.",
        ),
        MeetingItem(
            id="mtg-3",
            title="Reschedule: Design Partner Feedback Call",
            time_range="16:00 – 16:30",
            participants=["Liam O'Connor (Founder, Verve)"],
            location="Google Meet",
            status="conflict",
            brief="Overlaps with vendor SLA review; Calendar Agent proposes 11:00 tomorrow.",
        ),
    ]

    emails = [
        EmailItem(
            id="mail-1",
            sender="Elena Vance",
            sender_role="VP Operations · Northstar Logistics",
            subject="Updated seat count for Q1 enterprise agreement",
            summary="Requests adding 35 seats to the annual contract and asks for updated pricing before 3:00 PM.",
            received_at="18m ago",
            urgency="urgent",
            requires_reply=True,
        ),
        EmailItem(
            id="mail-2",
            sender="Marcus Sterling",
            sender_role="Managing Partner · Horizon Ventures",
            subject="Monthly board deck & cashflow snapshot",
            summary="Confirmed Thursday board call; requested latest ARR and burn summary ahead of the session.",
            received_at="1h ago",
            urgency="important",
            requires_reply=True,
        ),
        EmailItem(
            id="mail-3",
            sender="Stripe Billing",
            sender_role="Finance Notification",
            subject="Payout settled: $18,420.00",
            summary="Scheduled payout completed to primary operating account.",
            received_at="3h ago",
            urgency="normal",
            requires_reply=False,
        ),
    ]

    followups = [
        FollowUpItem(
            id="crm-1",
            customer_name="Elena Vance",
            company="Northstar Logistics",
            stage="Proposal Review",
            last_contact="2 days ago",
            next_step="Send revised 35-seat enterprise quote (approval required)",
            owner_agent="CRM Agent",
        ),
        FollowUpItem(
            id="crm-2",
            customer_name="Sofia Morales",
            company="Kestrel Health",
            stage="Qualified Lead",
            last_contact="4 days ago",
            next_step="Schedule 25-min product walkthrough",
            owner_agent="Calendar Agent",
        ),
        FollowUpItem(
            id="crm-3",
            customer_name="Daniel Cho",
            company="Apex Manufacturing",
            stage="Onboarding",
            last_contact="Yesterday",
            next_step="Share security compliance packet",
            owner_agent="Communication Agent",
        ),
    ]

    recommendations = [
        RecommendationItem(
            id="rec-1",
            title="Resolve 4:00 PM calendar conflict before noon",
            rationale="Your Design Partner call overlaps with the vendor SLA deadline. Moving the call to 11:00 AM tomorrow protects focus time.",
            suggested_agent="Calendar Agent",
            requires_approval=True,
            action_prompt="Propose a new time for the Design Partner Feedback Call tomorrow at 11:00 AM",
        ),
        RecommendationItem(
            id="rec-2",
            title="Prioritize Northstar Logistics seat expansion",
            rationale="Responding before 3:00 PM keeps the $42K annual expansion on track for this week's close.",
            suggested_agent="Communication Agent",
            requires_approval=True,
            action_prompt="Draft a reply to Elena Vance with the updated 35-seat enterprise pricing",
        ),
        RecommendationItem(
            id="rec-3",
            title="Generate board KPI digest",
            rationale="Horizon Ventures requested ARR and burn metrics ahead of Thursday's session.",
            suggested_agent="Business Intelligence Agent",
            requires_approval=False,
            action_prompt="Prepare a concise ARR, expenses, and runway summary for the board",
        ),
    ]

    return DashboardOverviewResponse(
        greeting=_build_greeting(user.full_name),
        date_label=datetime.now().strftime("%A, %b %d"),
        business_id=str(business.id),
        workspace_name=business.name,
        executive_summary=(
            f"You have {len(open_tasks)} open priority tasks in {business.name}, "
            f"{len(meetings)} scheduled meetings (1 conflict detected), and "
            f"{sum(1 for e in emails if e.requires_reply)} emails awaiting response."
        ),
        metrics=[
            MetricItem(
                id="open-tasks",
                label="Open tasks",
                value=str(len(open_tasks)),
                delta=f"{sum(1 for t in open_tasks if t.priority == 'high')} high priority",
                note="Stored in MySQL 8",
                trend="neutral",
            ),
            MetricItem(
                id="meetings",
                label="Today's meetings",
                value=str(len(meetings)),
                delta="1 conflict",
                note="Next at 09:30 AM",
                trend="neutral",
            ),
            MetricItem(
                id="emails",
                label="Priority emails",
                value=str(sum(1 for e in emails if e.urgency != "normal")),
                delta="1 urgent",
                note="Awaiting executive review",
                trend="up",
            ),
            MetricItem(
                id="pulse",
                label="Monthly revenue",
                value="$84.2K",
                delta="+14.6% MoM",
                note="Net margin 38.4%",
                trend="up",
            ),
        ],
        meetings=meetings,
        tasks=tasks,
        important_emails=emails,
        customer_followups=followups,
        business_activity=BusinessActivitySummary(
            revenue_mtd="$84,200",
            expenses_mtd="$51,860",
            net_margin="38.4%",
            active_leads=14,
            team_focus="Q1 Enterprise Closures & Onboarding Automation",
            highlights=[
                "Pipeline velocity up 18% over the last 14 days",
                "Customer response SLA holding at 2.1 hours",
                "2 vendor renewals scheduled for review this week",
            ],
        ),
        recommendations=recommendations,
        suggested_prompts=[
            "Prepare my daily briefing.",
            "What should I prioritize today?",
            "Summarize my important emails.",
            "Schedule a meeting with a customer.",
            "Show pending customer follow-ups.",
        ],
    )


def toggle_task(db: Session, business_id: UUID, task_id: UUID, completed: bool) -> TaskItem | None:
    task = db.execute(
        select(Task).where(Task.id == task_id, Task.business_id == business_id)
    ).scalar_one_or_none()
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
    task = Task(
        user_id=user_id,
        business_id=business_id,
        title=payload.title.strip(),
        due_label=payload.due_label,
        priority=payload.priority,
        category=payload.category,
        completed=False,
    )
    db.add(task)
    db.commit()
    db.refresh(task)
    return _task_to_schema(task)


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
