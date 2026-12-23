from fastapi import APIRouter, Depends

from app.api.deps import get_current_user
from app.models.user import User
from app.schemas.dashboard import AssistantMessageRequest, AssistantMessageResponse
from app.services.dashboard_service import preview_assistant_response

router = APIRouter(prefix="/assistant", tags=["assistant"])


@router.post("/preview", response_model=AssistantMessageResponse)
def assistant_preview(
    payload: AssistantMessageRequest,
    _: User = Depends(get_current_user),
) -> AssistantMessageResponse:
    return preview_assistant_response(payload.message)
