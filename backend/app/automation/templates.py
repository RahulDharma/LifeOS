from app.automation.schemas import WorkflowTemplateInfo

WORKFLOW_TEMPLATES: dict[str, WorkflowTemplateInfo] = {
    "daily_executive_briefing": WorkflowTemplateInfo(
        id="daily_executive_briefing",
        name="Daily Executive Briefing",
        description="Combines important emails, pending tasks, upcoming meetings, and customer follow-ups.",
        agents=["communication", "calendar_scheduler", "crm", "executive_assistant"],
        execution_mode="parallel",
        default_prompt=(
            "Prepare my Daily Executive Briefing combining important emails, pending tasks, "
            "upcoming meetings, and overdue customer follow-ups."
        ),
    ),
    "customer_followup": WorkflowTemplateInfo(
        id="customer_followup",
        name="Customer Follow-up Workflow",
        description="Identifies customers awaiting responses, retrieves CRM context, and prepares follow-up drafts.",
        agents=["crm", "communication"],
        execution_mode="sequential",
        default_prompt=(
            "Find overdue customer follow-ups, review their recent CRM context, "
            "and prepare approval-gated follow-up email drafts."
        ),
    ),
    "meeting_preparation": WorkflowTemplateInfo(
        id="meeting_preparation",
        name="Meeting Preparation Workflow",
        description="Collects upcoming meeting details, related emails, CRM customer info, and open tasks.",
        agents=["calendar_scheduler", "communication", "crm", "executive_assistant"],
        execution_mode="parallel",
        default_prompt=(
            "Prepare for tomorrow's meetings by gathering agenda details, related emails, "
            "customer context, and outstanding tasks."
        ),
    ),
    "business_performance": WorkflowTemplateInfo(
        id="business_performance",
        name="Business Performance Workflow",
        description="Collects available business metrics and activities to generate a performance summary.",
        agents=["business_intelligence", "executive_assistant"],
        execution_mode="sequential",
        default_prompt=(
            "Analyze this week's business performance, revenue/expense activities, and operational risks."
        ),
    ),
    "daily_task_planning": WorkflowTemplateInfo(
        id="daily_task_planning",
        name="Daily Task Planning",
        description="Analyzes outstanding tasks, priorities, deadlines, and calendar availability.",
        agents=["executive_assistant", "calendar_scheduler"],
        execution_mode="sequential",
        default_prompt=(
            "Review my outstanding tasks, priorities, deadlines, and calendar availability "
            "to suggest an actionable daily plan."
        ),
    ),
}
