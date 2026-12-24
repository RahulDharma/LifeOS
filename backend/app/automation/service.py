import asyncio
import time
from datetime import datetime, timezone
from uuid import UUID, uuid4

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.agents import agent_registry
from app.agents.base.agent_context import AgentContext
from app.agents.base.agent_schemas import AgentInput
from app.automation.schemas import (
    AutomationApprovalDecisionResponse,
    AutomationRunRequest,
    WorkflowTemplateInfo,
)
from app.automation.templates import WORKFLOW_TEMPLATES
from app.integrations.gmail_send_service import approve_and_send_email
from app.integrations.google_calendar_approval_service import approve_and_execute_calendar
from app.integrations.schemas import CalendarApprovalActionPayload, GmailApproveSendPayload
from app.models.governance import AgentExecutionLog, ApprovalRequest
from app.models.user import Business, User
from app.orchestration.schemas import OrchestratorRunResponse
from app.orchestration.services.approval_service import create_approval_requests, get_approval_by_id
from app.orchestration.services.orchestrator_service import orchestrator_service


class AutomationEngineService:
    def list_templates(self) -> list[WorkflowTemplateInfo]:
        return list(WORKFLOW_TEMPLATES.values())

    async def run_automation(
        self,
        *,
        db: Session,
        user: User,
        business: Business,
        payload: AutomationRunRequest,
    ) -> OrchestratorRunResponse:
        if payload.template_id:
            tpl = WORKFLOW_TEMPLATES.get(payload.template_id)
            if tpl is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Unknown workflow template '{payload.template_id}'.",
                )
            return await self._run_template_workflow(
                db=db,
                user=user,
                business=business,
                template=tpl,
                instruction=payload.instruction or tpl.default_prompt,
                execution_mode=payload.execution_mode or tpl.execution_mode,
                conversation_id=payload.conversation_id,
                provider=payload.provider,
                model=payload.model,
            )

        # Natural-language automation routes through the existing LangGraph orchestrator
        return await orchestrator_service.run(
            db=db,
            user=user,
            business=business,
            message=payload.instruction,
            conversation_id=payload.conversation_id,
            provider=payload.provider,
            model=payload.model,
        )

    async def _run_template_workflow(
        self,
        *,
        db: Session,
        user: User,
        business: Business,
        template: WorkflowTemplateInfo,
        instruction: str,
        execution_mode: str,
        conversation_id: UUID | None,
        provider: str | None,
        model: str | None,
    ) -> OrchestratorRunResponse:
        started_at = time.perf_counter()
        execution_id = uuid4()

        context = AgentContext(
            db=db,
            user_id=user.id,
            user_name=user.full_name,
            business_id=business.id,
            business_name=business.name,
            business_industry=business.industry,
            conversation_id=conversation_id,
            execution_id=execution_id,
            user_message=instruction,
            provider=provider or "gemini",
            model=model or "",
        )

        plan_steps = [
            {
                "step_number": idx,
                "title": f"Run {agent_id.replace('_', ' ').title()}",
                "description": instruction,
                "assigned_agent": agent_id,
                "depends_on": [] if execution_mode == "parallel" else ([idx - 1] if idx > 1 else []),
                "expected_output": f"Structured output from {agent_id}",
                "operation_scope": "internal_read",
                "requires_approval": False,
            }
            for idx, agent_id in enumerate(template.agents, start=1)
        ]

        agent_results: list[dict] = []
        outputs_by_step: dict[int, dict] = {}

        async def _invoke_step(step: dict) -> dict:
            aid = step["assigned_agent"]
            agent = agent_registry.get(aid)
            if agent is None:
                return {
                    "agent_id": aid,
                    "agent_name": aid,
                    "step_number": step["step_number"],
                    "status": "unavailable",
                    "operation_scope": "internal_read",
                    "summary": f"Agent '{aid}' is unavailable.",
                    "data": {},
                    "proposed_actions": [],
                    "approval_required": False,
                    "error_message": "Agent unavailable",
                    "duration_ms": 0,
                }
            dep_outputs = {
                dep: outputs_by_step[dep]
                for dep in step["depends_on"]
                if dep in outputs_by_step
            }
            res = await agent.run(
                context,
                AgentInput(
                    instruction=instruction,
                    step_number=step["step_number"],
                    dependency_outputs=dep_outputs,
                ),
            )
            return res.model_dump()

        if execution_mode == "parallel":
            # Note: agents share SQLAlchemy Session; run read-only coroutines sequentially if db-bound
            # or gather safely when agents are async-compatible. Using gather with exception capture
            # supports parallel execution while handling partial failures cleanly.
            raw_results = await asyncio.gather(
                *[_invoke_step(s) for s in plan_steps],
                return_exceptions=True,
            )
            for s, r in zip(plan_steps, raw_results):
                if isinstance(r, Exception):
                    agent_results.append({
                        "agent_id": s["assigned_agent"],
                        "agent_name": s["assigned_agent"],
                        "step_number": s["step_number"],
                        "status": "failed",
                        "operation_scope": "internal_read",
                        "summary": f"Step failed: {r}",
                        "data": {},
                        "proposed_actions": [],
                        "approval_required": False,
                        "error_message": str(r),
                        "duration_ms": 0,
                    })
                else:
                    agent_results.append(r)
        else:
            for s in plan_steps:
                r = await _invoke_step(s)
                agent_results.append(r)
                outputs_by_step[s["step_number"]] = r.get("data") or {}

        proposals: list[dict] = []
        summaries: list[str] = []
        has_failure = False
        for ar in agent_results:
            if ar["status"] in ("failed", "unavailable"):
                has_failure = True
            if ar.get("summary"):
                summaries.append(f"[{ar['agent_name']}] {ar['summary']}")
            for p in ar.get("proposed_actions") or []:
                proposals.append({**p, "assigned_agent": ar["agent_id"]})

        approval_required = any(p.get("requires_approval") for p in proposals)
        if approval_required:
            exec_status = "awaiting_approval"
            approval_status = "pending"
        elif has_failure and any(ar["status"] == "completed" for ar in agent_results):
            exec_status = "partially_completed"
            approval_status = "not_required"
        elif has_failure:
            exec_status = "failed"
            approval_status = "not_required"
        else:
            exec_status = "completed"
            approval_status = "not_required"

        final_response = (
            f"Workflow: {template.name}\n\n" + "\n\n".join(summaries)
            if summaries
            else f"Workflow '{template.name}' completed."
        )
        duration_ms = int((time.perf_counter() - started_at) * 1000)

        log = AgentExecutionLog(
            id=execution_id,
            user_id=user.id,
            business_id=business.id,
            conversation_id=conversation_id,
            agent_name="automation_engine",
            intent=template.id,
            status=exec_status,
            selected_agents=template.agents,
            execution_plan=plan_steps,
            agent_results=agent_results,
            approval_status=approval_status,
            provider=context.provider,
            model=context.model or None,
            input_summary=instruction[:500],
            output_summary=final_response[:1000],
            duration_ms=duration_ms,
            completed_at=datetime.now(timezone.utc),
        )
        db.add(log)
        if proposals:
            create_approval_requests(
                db,
                user_id=user.id,
                business_id=business.id,
                execution_id=execution_id,
                proposals=proposals,
            )
        db.commit()

        return OrchestratorRunResponse(
            execution_id=execution_id,
            conversation_id=conversation_id or uuid4(),
            message_id=uuid4(),
            intent="multi_step_workflow",
            intent_confidence=1.0,
            intent_explanation=f"{template.name}: {template.description}",
            complexity="complex",
            requires_planning=True,
            execution_plan=plan_steps,
            agent_results=agent_results,
            selected_agents=template.agents,
            operation_scope="external_action" if approval_required else "internal_read",
            action_proposals=proposals,
            approval_required=approval_required,
            approval_status=approval_status,
            execution_status=exec_status,
            final_response=final_response,
            provider=context.provider,
            model=context.model or "default",
        )

    async def approve_action(
        self,
        *,
        db: Session,
        user_id: UUID,
        business_id: UUID,
        approval_id: UUID,
        action_hash: str | None = None,
    ) -> AutomationApprovalDecisionResponse:
        record = get_approval_by_id(
            db, approval_id=approval_id, user_id=user_id, business_id=business_id
        )
        stored = dict(record.payload_json or {})

        if record.status != "pending":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Duplicate execution prevented: approval is already '{record.status}'.",
            )

        # Route specialized Gmail / Calendar approvals to their exact hash-bound executors
        if record.action_type == "send_email" and stored.get("to") and stored.get("body"):
            res = await approve_and_send_email(
                db,
                user_id=user_id,
                business_id=business_id,
                approval_id=approval_id,
                payload=GmailApproveSendPayload(draft_hash=action_hash),
            )
            return AutomationApprovalDecisionResponse(
                approval_id=str(approval_id),
                action_type=record.action_type,
                status=res.status,
                detail=res.detail or "Email sent via Gmail.",
                decided_at=datetime.now(timezone.utc),
            )

        if record.action_type.startswith("calendar_") and stored.get("operation"):
            res = await approve_and_execute_calendar(
                db,
                user_id=user_id,
                business_id=business_id,
                approval_id=approval_id,
                payload=CalendarApprovalActionPayload(action_hash=action_hash),
            )
            return AutomationApprovalDecisionResponse(
                approval_id=str(approval_id),
                action_type=record.action_type,
                status=res.status,
                detail=res.detail or "Calendar operation executed.",
                decided_at=datetime.now(timezone.utc),
            )

        # Generic workflow proposal approval (audit-logged, never auto-publishes externally)
        record.status = "approved"
        record.decided_at = datetime.now(timezone.utc)
        db.add(
            AgentExecutionLog(
                user_id=user_id,
                business_id=business_id,
                agent_name=record.agent_name,
                intent=f"approval_{record.action_type}",
                status="completed",
                approval_status="approved",
                output_summary=f"User approved proposed action: {record.summary[:300]}",
                completed_at=datetime.now(timezone.utc),
            )
        )
        db.commit()
        db.refresh(record)
        return AutomationApprovalDecisionResponse(
            approval_id=str(record.id),
            action_type=record.action_type,
            status=record.status,
            detail="Proposed action approved and logged.",
            decided_at=record.decided_at,
        )

    def reject_action(
        self,
        *,
        db: Session,
        user_id: UUID,
        business_id: UUID,
        approval_id: UUID,
    ) -> AutomationApprovalDecisionResponse:
        record = get_approval_by_id(
            db, approval_id=approval_id, user_id=user_id, business_id=business_id
        )
        if record.status != "pending":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Approval request is already '{record.status}'.",
            )
        record.status = "rejected"
        record.decided_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(record)
        return AutomationApprovalDecisionResponse(
            approval_id=str(record.id),
            action_type=record.action_type,
            status=record.status,
            detail="Proposed action rejected. No external operation was executed.",
            decided_at=record.decided_at,
        )


automation_engine_service = AutomationEngineService()
