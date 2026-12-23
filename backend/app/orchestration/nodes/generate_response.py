from app.ai.providers.base import AIProviderError
from app.ai.schemas.ai_request import AIMessageItem, AIProviderGenerateRequest
from app.ai.services.provider_manager import provider_manager
from app.orchestration.state import OrchestratorState


async def generate_response_node(state: OrchestratorState) -> dict:
    user_message = state["user_message"]
    intent = state.get("intent", "unknown")
    agent_results = state.get("agent_results") or []
    selected_agents = state.get("selected_agents") or ["executive_assistant"]
    approval_required = bool(state.get("approval_required", False))
    proposals = state.get("action_proposals") or []
    current_status = state.get("execution_status", "completed")

    if len(agent_results) == 1 and agent_results[0].get("summary"):
        # Single-agent execution already synthesized a grounded response
        final_text = str(agent_results[0]["summary"])
        return {
            "final_response": final_text,
            "execution_status": "awaiting_approval" if approval_required else current_status,
        }

    agent_outputs_text = "\n\n".join(
        f"[{r.get('agent_name', r.get('agent_id'))} · {r.get('status')}]\n{r.get('summary', '')}"
        for r in agent_results
    )
    approval_note = (
        f"IMPORTANT: {len(proposals)} proposed action(s) require explicit user approval and were NOT executed."
        if approval_required
        else "No external actions were executed."
    )

    system_instruction = (
        f"You are LifeOS, AI Executive Assistant for {state.get('user_name', 'Executive')} "
        f"at {state.get('business_name', 'Workspace')}.\n"
        f"Detected Intent: {intent}\n"
        f"Executed Agents: {', '.join(selected_agents)}\n"
        f"Agent Outputs:\n{agent_outputs_text}\n\n"
        f"{approval_note}\n\n"
        "Combine the agent outputs above into one clear, cohesive executive response. "
        "Never invent numbers or claim unexecuted external actions succeeded."
    )

    history = state.get("conversation_history") or []
    messages: list[AIMessageItem] = [
        AIMessageItem(
            role=m.get("role", "user") if m.get("role") in ("user", "assistant", "system") else "user",  # type: ignore[arg-type]
            content=m.get("content", ""),
        )
        for m in history
        if m.get("content")
    ]
    messages.append(AIMessageItem(role="user", content=user_message))

    try:
        provider, model = provider_manager.resolve_provider_and_model(
            provider_name=state.get("provider"),
            model_name=state.get("model"),
        )
        req = AIProviderGenerateRequest(
            messages=messages,
            system_instruction=system_instruction,
            model=model,
            temperature=0.3,
            max_tokens=900,
            structured_output=False,
        )
        res = await provider.generate(req)
        final_text = res.raw_text.strip() or res.structured.message
        return {
            "final_response": final_text,
            "execution_status": "awaiting_approval" if approval_required else current_status,
            "provider": provider.name,
            "model": model,
        }
    except AIProviderError:
        # Safe fallback: combine agent summaries directly if final synthesis LLM call fails
        combined = "\n\n".join(
            f"**{r.get('agent_name', r.get('agent_id'))}**: {r.get('summary', '')}"
            for r in agent_results
            if r.get("summary")
        )
        return {
            "final_response": combined or "Completed agent steps.",
            "execution_status": "awaiting_approval" if approval_required else current_status,
        }
