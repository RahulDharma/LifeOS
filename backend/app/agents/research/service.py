from uuid import UUID

from sqlalchemy.orm import Session

from app.research.research_service import infer_research_category, research_service
from app.research.schemas import ResearchReportCreateRequest, ResearchReportResponse


async def run_live_research_for_agent(
    *,
    db: Session | None,
    user_id: UUID,
    business_id: UUID,
    business_name: str,
    business_industry: str,
    conversation_id: UUID | None,
    instruction: str,
    provider: str | None = None,
    model: str | None = None,
) -> ResearchReportResponse:
    category = infer_research_category(instruction)
    req = ResearchReportCreateRequest(
        query=instruction.strip()[:500],
        category=category,
        search_depth="basic",
        max_results=5,
        conversation_id=conversation_id,
        provider=provider,
        model=model,
        save_report=db is not None,
    )
    return await research_service.generate_report(
        db=db,
        user_id=user_id,
        business_id=business_id,
        business_name=business_name,
        business_industry=business_industry,
        request=req,
    )
