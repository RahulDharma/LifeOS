import json
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.ai.providers.base import AIProviderError
from app.ai.schemas.ai_request import AIChatRequest
from app.ai.schemas.ai_response import (
    AIChatResponse,
    AIModelInfo,
    AIProviderInfo,
    ConversationDetailResponse,
    ConversationSummary,
)
from app.ai.services.ai_service import ai_service
from app.ai.services.provider_manager import provider_manager
from app.api.deps import get_authorized_business, get_current_user
from app.db.session import get_db
from app.models.user import Business, User

router = APIRouter(prefix="/ai", tags=["ai"])


@router.get("/providers", response_model=list[AIProviderInfo])
def list_ai_providers(_: User = Depends(get_current_user)) -> list[AIProviderInfo]:
    return provider_manager.list_providers()


@router.get("/models", response_model=list[AIModelInfo])
def list_ai_models(
    provider: str | None = Query(default=None),
    _: User = Depends(get_current_user),
) -> list[AIModelInfo]:
    try:
        return provider_manager.list_models(provider)
    except AIProviderError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)


@router.post("/chat")
async def chat_with_ai(
    payload: AIChatRequest,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
):
    if payload.stream:
        async def event_generator():
            try:
                async for chunk in ai_service.stream_chat(
                    db=db,
                    user=current_user,
                    business=business,
                    message=payload.message,
                    conversation_id=payload.conversation_id,
                    provider=payload.provider,
                    model=payload.model,
                ):
                    yield chunk
            except AIProviderError as exc:
                yield f"data: {json.dumps({'type': 'error', 'code': exc.code, 'detail': exc.message})}\n\n"

        return StreamingResponse(event_generator(), media_type="text/event-stream")

    try:
        return await ai_service.generate(
            db=db,
            user=current_user,
            business=business,
            message=payload.message,
            conversation_id=payload.conversation_id,
            provider=payload.provider,
            model=payload.model,
        )
    except AIProviderError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)


@router.get("/conversations", response_model=list[ConversationSummary])
def list_conversations(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> list[ConversationSummary]:
    return ai_service.list_conversations(
        db,
        user_id=current_user.id,
        business_id=business.id,
        limit=limit,
        offset=offset,
    )


@router.get("/conversations/{conversation_id}", response_model=ConversationDetailResponse)
def get_conversation(
    conversation_id: UUID,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> ConversationDetailResponse:
    return ai_service.get_conversation_detail(
        db,
        conversation_id=conversation_id,
        user_id=current_user.id,
        business_id=business.id,
        limit=limit,
        offset=offset,
    )


@router.delete("/conversations/{conversation_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_conversation(
    conversation_id: UUID,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> None:
    ai_service.delete_conversation(
        db,
        conversation_id=conversation_id,
        user_id=current_user.id,
        business_id=business.id,
    )


@router.post("/conversations/{conversation_id}/messages", response_model=AIChatResponse)
async def send_conversation_message(
    conversation_id: UUID,
    payload: AIChatRequest,
    current_user: User = Depends(get_current_user),
    business: Business = Depends(get_authorized_business),
    db: Session = Depends(get_db),
) -> AIChatResponse:
    try:
        return await ai_service.generate(
            db=db,
            user=current_user,
            business=business,
            message=payload.message,
            conversation_id=conversation_id,
            provider=payload.provider,
            model=payload.model,
        )
    except AIProviderError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)
