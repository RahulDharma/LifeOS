import json
from typing import AsyncIterator
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from app.ai.providers.base import parse_structured_ai_output
from app.ai.schemas.ai_request import AIMessageItem, AIProviderGenerateRequest
from app.ai.schemas.ai_response import (
    AIChatResponse,
    ConversationDetailResponse,
    ConversationSummary,
    MessageRecordResponse,
)
from app.ai.services.prompt_service import build_executive_system_instruction
from app.ai.services.provider_manager import provider_manager
from app.models.user import Business, User
from app.models.workspace import Conversation, Message


class AIService:
    """Unified AI service managing provider calls and scoped conversation persistence."""

    def _get_owned_conversation(
        self,
        db: Session,
        *,
        conversation_id: UUID,
        user_id: UUID,
        business_id: UUID,
    ) -> Conversation:
        conversation = db.execute(
            select(Conversation).where(
                Conversation.id == conversation_id,
                Conversation.user_id == user_id,
                Conversation.business_id == business_id,
            )
        ).scalar_one_or_none()
        if conversation is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Conversation not found",
            )
        return conversation

    def list_conversations(
        self,
        db: Session,
        *,
        user_id: UUID,
        business_id: UUID,
        limit: int = 20,
        offset: int = 0,
    ) -> list[ConversationSummary]:
        rows = db.execute(
            select(Conversation)
            .where(
                Conversation.user_id == user_id,
                Conversation.business_id == business_id,
            )
            .order_by(desc(Conversation.updated_at))
            .offset(offset)
            .limit(limit)
        ).scalars().all()

        summaries: list[ConversationSummary] = []
        for conv in rows:
            count = db.execute(
                select(func.count(Message.id)).where(Message.conversation_id == conv.id)
            ).scalar_one()
            summaries.append(
                ConversationSummary(
                    id=conv.id,
                    business_id=conv.business_id,
                    title=conv.title,
                    status=conv.status,
                    created_at=conv.created_at,
                    updated_at=conv.updated_at,
                    message_count=int(count or 0),
                )
            )
        return summaries

    def get_conversation_detail(
        self,
        db: Session,
        *,
        conversation_id: UUID,
        user_id: UUID,
        business_id: UUID,
        limit: int = 50,
        offset: int = 0,
    ) -> ConversationDetailResponse:
        conv = self._get_owned_conversation(
            db,
            conversation_id=conversation_id,
            user_id=user_id,
            business_id=business_id,
        )
        total = db.execute(
            select(func.count(Message.id)).where(Message.conversation_id == conv.id)
        ).scalar_one()
        messages = db.execute(
            select(Message)
            .where(Message.conversation_id == conv.id)
            .order_by(Message.created_at.asc())
            .offset(offset)
            .limit(limit)
        ).scalars().all()

        return ConversationDetailResponse(
            conversation=ConversationSummary(
                id=conv.id,
                business_id=conv.business_id,
                title=conv.title,
                status=conv.status,
                created_at=conv.created_at,
                updated_at=conv.updated_at,
                message_count=int(total or 0),
            ),
            messages=[MessageRecordResponse.model_validate(m) for m in messages],
        )

    def delete_conversation(
        self,
        db: Session,
        *,
        conversation_id: UUID,
        user_id: UUID,
        business_id: UUID,
    ) -> None:
        conv = self._get_owned_conversation(
            db,
            conversation_id=conversation_id,
            user_id=user_id,
            business_id=business_id,
        )
        db.delete(conv)
        db.commit()

    def _prepare_conversation_and_context(
        self,
        db: Session,
        *,
        user: User,
        business: Business,
        message_text: str,
        conversation_id: UUID | None,
    ) -> tuple[Conversation, list[AIMessageItem]]:
        if conversation_id is not None:
            conv = self._get_owned_conversation(
                db,
                conversation_id=conversation_id,
                user_id=user.id,
                business_id=business.id,
            )
        else:
            title = message_text.strip()[:72]
            if len(message_text.strip()) > 72:
                title = f"{title}…"
            conv = Conversation(
                user_id=user.id,
                business_id=business.id,
                title=title or "Executive Session",
                status="active",
            )
            db.add(conv)
            db.flush()

        # Load last 20 messages for context before appending the new user message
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
            content=message_text.strip(),
        )
        db.add(user_msg)
        db.commit()
        db.refresh(conv)

        context_messages: list[AIMessageItem] = [
            AIMessageItem(
                role=row.role if row.role in ("user", "assistant", "system") else "user",  # type: ignore[arg-type]
                content=row.content,
            )
            for row in history_rows
        ]
        context_messages.append(AIMessageItem(role="user", content=message_text.strip()))
        return conv, context_messages

    async def generate(
        self,
        *,
        db: Session,
        user: User,
        business: Business,
        message: str,
        conversation_id: UUID | None = None,
        provider: str | None = None,
        model: str | None = None,
    ) -> AIChatResponse:
        resolved_provider, resolved_model = provider_manager.resolve_provider_and_model(
            provider_name=provider,
            model_name=model,
        )
        conv, context_messages = self._prepare_conversation_and_context(
            db,
            user=user,
            business=business,
            message_text=message,
            conversation_id=conversation_id,
        )

        system_instruction = build_executive_system_instruction(
            user_name=user.full_name,
            business_name=business.name,
            industry=business.industry,
            currency=business.currency,
        )
        gen_request = AIProviderGenerateRequest(
            messages=context_messages,
            system_instruction=system_instruction,
            model=resolved_model,
            structured_output=True,
        )
        result = await resolved_provider.generate(gen_request)

        # Store assistant response and safe metadata (never API keys)
        assistant_msg = Message(
            conversation_id=conv.id,
            user_id=user.id,
            role="assistant",
            content=result.structured.message,
            metadata_json={
                "provider": result.provider,
                "model": result.model,
                "intent": result.structured.intent,
                "confidence": result.structured.confidence,
                "requires_clarification": result.structured.requires_clarification,
                "suggested_actions": [a.model_dump() for a in result.structured.suggested_actions],
                "execution_status": result.structured.execution_status,
                "usage": result.usage.model_dump() if result.usage else None,
            },
        )
        db.add(assistant_msg)
        db.commit()
        db.refresh(assistant_msg)

        return AIChatResponse(
            conversation_id=conv.id,
            message_id=assistant_msg.id,
            provider=result.provider,
            model=result.model,
            usage=result.usage,
            response=result.structured,
        )

    async def stream_chat(
        self,
        *,
        db: Session,
        user: User,
        business: Business,
        message: str,
        conversation_id: UUID | None = None,
        provider: str | None = None,
        model: str | None = None,
    ) -> AsyncIterator[str]:
        resolved_provider, resolved_model = provider_manager.resolve_provider_and_model(
            provider_name=provider,
            model_name=model,
        )
        conv, context_messages = self._prepare_conversation_and_context(
            db,
            user=user,
            business=business,
            message_text=message,
            conversation_id=conversation_id,
        )

        system_instruction = build_executive_system_instruction(
            user_name=user.full_name,
            business_name=business.name,
            industry=business.industry,
            currency=business.currency,
        ) + "\nFor streaming mode, respond in clear natural prose directly to the executive."

        gen_request = AIProviderGenerateRequest(
            messages=context_messages,
            system_instruction=system_instruction,
            model=resolved_model,
            structured_output=False,
        )

        chunks: list[str] = []
        yield f"data: {json.dumps({'type': 'meta', 'conversation_id': str(conv.id), 'provider': resolved_provider.name, 'model': resolved_model})}\n\n"

        async for delta in resolved_provider.stream(gen_request):
            chunks.append(delta)
            yield f"data: {json.dumps({'type': 'delta', 'content': delta})}\n\n"

        full_text = "".join(chunks).strip()
        structured = parse_structured_ai_output(full_text)

        assistant_msg = Message(
            conversation_id=conv.id,
            user_id=user.id,
            role="assistant",
            content=structured.message,
            metadata_json={
                "provider": resolved_provider.name,
                "model": resolved_model,
                "intent": structured.intent,
                "confidence": structured.confidence,
                "requires_clarification": structured.requires_clarification,
                "suggested_actions": [a.model_dump() for a in structured.suggested_actions],
                "execution_status": structured.execution_status,
            },
        )
        db.add(assistant_msg)
        db.commit()
        db.refresh(assistant_msg)

        done_payload = AIChatResponse(
            conversation_id=conv.id,
            message_id=assistant_msg.id,
            provider=resolved_provider.name,
            model=resolved_model,
            usage=None,
            response=structured,
        ).model_dump(mode="json")
        yield f"data: {json.dumps({'type': 'done', 'data': done_payload})}\n\n"


ai_service = AIService()
