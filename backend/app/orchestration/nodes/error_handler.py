from app.orchestration.state import OrchestratorState


async def error_handler_node(state: OrchestratorState) -> dict:
    err = state.get("error_message") or "An unexpected orchestration error occurred."
    return {
        "execution_status": "failed",
        "approval_required": False,
        "approval_status": "not_required",
        "final_response": f"LifeOS could not complete this request: {err}",
    }
