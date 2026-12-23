from fastapi import APIRouter

from app.core.config import settings
from app.db.session import check_database_health
from app.schemas.dashboard import DatabaseHealth, HealthResponse

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    db_status = check_database_health()
    overall_status = "ok" if db_status["status"] == "connected" else "degraded"
    return HealthResponse(
        status=overall_status,
        service="lifeos-api",
        version=settings.app_version,
        environment=settings.app_env,
        database=DatabaseHealth(**db_status),
    )
