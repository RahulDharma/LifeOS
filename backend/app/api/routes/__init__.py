from fastapi import APIRouter

from app.api.routes.agents import router as agents_router
from app.api.routes.ai import router as ai_router
from app.api.routes.assistant import router as assistant_router
from app.api.routes.auth import router as auth_router
from app.api.routes.bi import router as bi_router
from app.api.routes.automations import router as automations_router
from app.api.routes.businesses import router as businesses_router
from app.api.routes.communications import router as communications_router
from app.api.routes.customers import router as customers_router
from app.api.routes.dashboard import router as dashboard_router
from app.api.routes.health import router as health_router
from app.api.routes.integrations import router as integrations_router
from app.api.routes.meetings import router as meetings_router
from app.api.routes.orchestrator import router as orchestrator_router
from app.api.routes.research import router as research_router

router = APIRouter()
router.include_router(health_router)
router.include_router(auth_router)
router.include_router(bi_router)
router.include_router(businesses_router)
router.include_router(communications_router)
router.include_router(customers_router)
router.include_router(dashboard_router)
router.include_router(ai_router)
router.include_router(agents_router)
router.include_router(automations_router)
router.include_router(orchestrator_router)
router.include_router(integrations_router)
router.include_router(meetings_router)
router.include_router(research_router)
router.include_router(assistant_router)
