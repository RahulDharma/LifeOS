import time
import uuid
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.agents.base.agent_context import AgentContext
from app.agents.base.agent_result import AgentResult
from app.ai.config import get_default_model_for_provider, get_default_provider
from app.models.user import Business, User, UserPermission
from app.models.workspace import Conversation, Message
from app.orchestration.graph import orchestrator_graph
from app.orchestration.schemas import (
    ActionProposal,
    ExecutionPlanStep,
    OrchestratorRunResponse,
)
from app.orchestration.services.approval_service import create_approval_requests
from app.orchestration.services.execution_service import create_execution_log
from app.orchestration.state import OrchestratorState


class OrchestratorService:
    """Coordinates LangGraph execution, specialized agents, approvals, and execution logs."""

    def _get_owned_conversation(
        self,
        db: Session,
        *,
        conversation_id: UUID,
        user_id: UUID,
        business_id: UUID,
    ) -> Conversation:
        conv = db.execute(
            select(Conversation).where(
                Conversation.id == conversation_id,
                Conversation.user_id == user_id,
                Conversation.business_id == business_id,
            )
        ).scalar_one_or_none()
        if conv is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Conversation not found",
            )
        return conv

    def _build_agent_context(
        self,
        db: Session,
        *,
        user: User,
        business: Business,
        conversation_id: UUID,
        execution_id: UUID,
        message: str,
        provider: str,
        model: str,
    ) -> AgentContext:
        perm = db.execute(
            select(UserPermission).where(
                UserPermission.user_id == user.id,
                UserPermission.business_id == business.id,
            )
        ).scalar_one_or_none()

        is_owner = business.owner_id == user.id
        role = perm.role if perm else ("owner" if is_owner else "member")
        can_approve = perm.can_approve_sensitive_actions if perm else is_owner
        allowed_agents = perm.allowed_agents if (perm and perm.allowed_agents) else ["*"]

        return AgentContext(
            db=db,
            user_id=user.id,
            business_id=business.id,
            conversation_id=conversation_id,
            execution_id=execution_id,
            user_message=message,
            user_name=user.full_name,
            business_name=business.name,
            business_industry=business.industry,
            business_currency=business.currency,
            provider=provider,
            model=model,
            role=role,
            can_approve_sensitive_actions=can_approve,
            allowed_agents=list(allowed_agents),
        )

    async def run(
        self,
        *,
        db: Session,
        user: User,
        business: Business,
        message: str,
        conversation_id: UUID | None = None,
        provider: str | None = None,
        model: str | None = None,
    ) -> OrchestratorRunResponse:
        started_at = time.perf_counter()
        execution_id = uuid.uuid4()

        if conversation_id is not None:
            conv = self._get_owned_conversation(
                db,
                conversation_id=conversation_id,
                user_id=user.id,
                business_id=business.id,
            )
        else:
            title = message.strip()[:72]
            if len(message.strip()) > 72:
                title = f"{title}…"
            conv = Conversation(
                user_id=user.id,
                business_id=business.id,
                title=title or "Executive Orchestration",
                status="active",
            )
            db.add(conv)
            db.flush()

        history_rows = db.execute(
            select(Message)
            .where(Message.conversation_id == conv.id)
            .order_by(Message.created_at.desc())
            .limit(20)
        ).scalars().all()
        history_rows.reverse()

        user_msg = Message(
            conversation_id=conv.id,
            user_id=user.id,
            role="user",
            content=message.strip(),
        )
        db.add(user_msg)
        db.commit()
        db.refresh(conv)

        selected_provider = (provider or get_default_provider()).strip().lower()
        selected_model = (model or get_default_model_for_provider(selected_provider)).strip()

        agent_context = self._build_agent_context(
            db,
            user=user,
            business=business,
            conversation_id=conv.id,
            execution_id=execution_id,
            message=message.strip(),
            provider=selected_provider,
            model=selected_model,
        )

        initial_state: OrchestratorState = {
            "user_id": str(user.id),
            "business_id": str(business.id),
            "conversation_id": str(conv.id),
            "execution_id": str(execution_id),
            "user_message": message.strip(),
            "user_name": user.full_name,
            "business_name": business.name,
            "conversation_history": [
                {"role": r.role, "content": r.content} for r in history_rows
            ],
            "provider": selected_provider,
            "model": selected_model,
            "execution_status": "analyzing",
            "approval_required": False,
            "approval_status": "not_required",
            "execution_plan": [],
            "agent_results": [],
            "selected_agents": ["executive_assistant"],
            "action_proposals": [],
            "metadata": {},
        }

        final_state = await orchestrator_graph.ainvoke(
            initial_state,
            config={"configurable": {"agent_context": agent_context}},
        )
        duration_ms = int((time.perf_counter() - started_at) * 1000)

        plan_steps = [
            ExecutionPlanStep.model_validate(s)
            for s in (final_state.get("execution_plan") or [])
        ]
        agent_results = [
            AgentResult.model_validate(r)
            for r in (final_state.get("agent_results") or [])
        ]
        proposals = [
            ActionProposal.model_validate(p)
            for p in (final_state.get("action_proposals") or [])
        ]
        selected_agents = final_state.get("selected_agents") or ["executive_assistant"]
        intent = final_state.get("intent", "unknown")
        intent_confidence = float(final_state.get("intent_confidence", 0.5))
        intent_explanation = final_state.get("intent_explanation", "Understood request.")
        complexity = final_state.get("complexity", "simple")
        requires_planning = bool(final_state.get("requires_planning", False))
        operation_scope = final_state.get("operation_scope", "response_only")
        approval_required = bool(final_state.get("approval_required", False))
        approval_status = final_state.get("approval_status", "not_required")
        execution_status = final_state.get("execution_status", "completed")
        final_response = final_state.get("final_response", "")
        error_message = final_state.get("error_message")
        used_provider = final_state.get("provider", selected_provider)
        used_model = final_state.get("model", selected_model)

        if approval_required and proposals:
            create_approval_requests(
                db,
                user_id=user.id,
                business_id=business.id,
                execution_id=execution_id,
                proposals=[p.model_dump() for p in proposals],
            )

        serialized_results = [r.model_dump(mode="json") for r in agent_results]

        create_execution_log(
            db,
            execution_id=execution_id,
            user_id=user.id,
            business_id=business.id,
            conversation_id=conv.id,
            user_message=message.strip(),
            intent=intent,
            status_value=execution_status,
            selected_agents=list(selected_agents),
            execution_plan=[s.model_dump() for s in plan_steps],
            agent_results=serialized_results,
            approval_status=approval_status,
            provider=used_provider,
            model=used_model,
            output_summary=final_response,
            error_message=error_message,
            duration_ms=duration_ms,
        )

        assistant_msg = Message(
            conversation_id=conv.id,
            user_id=user.id,
            role="assistant",
            content=final_response,
            metadata_json={
                "execution_id": str(execution_id),
                "provider": used_provider,
                "model": used_model,
                "intent": intent,
                "intent_confidence": intent_confidence,
                "intent_explanation": intent_explanation,
                "complexity": complexity,
                "requires_planning": requires_planning,
                "execution_plan": [s.model_dump() for s in plan_steps],
                "agent_results": serialized_results,
                "selected_agents": list(selected_agents),
                "operation_scope": operation_scope,
                "action_proposals": [p.model_dump() for p in proposals],
                "approval_required": approval_required,
                "approval_status": approval_status,
                "execution_status": execution_status,
            },
        )
        db.add(assistant_msg)
        db.commit()
        db.refresh(assistant_msg)

        return OrchestratorRunResponse(
            execution_id=execution_id,
            conversation_id=conv.id,
            message_id=assistant_msg.id,
            intent=intent,  # type: ignore[arg-type]
            intent_confidence=intent_confidence,
            intent_explanation=intent_explanation,
            complexity=complexity,  # type: ignore[arg-type]
            requires_planning=requires_planning,
            execution_plan=plan_steps,
            agent_results=agent_results,
            selected_agents=selected_agents,  # type: ignore[arg-type]
            operation_scope=operation_scope,  # type: ignore[arg-type]
            action_proposals=proposals,
            approval_required=approval_required,
            approval_status=approval_status,  # type: ignore[arg-type]
            execution_status=execution_status,  # type: ignore[arg-type]
            final_response=final_response,
            provider=used_provider,
            model=used_model,
            error_message=error_message,
        )


orchestrator_service = OrchestratorService()
