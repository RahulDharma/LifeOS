# LifeOS Phase 4: LangGraph Intelligent Orchestration Engine

## Overview

`backend/app/orchestration/` implements the centralized LangGraph orchestrator that sits between the authenticated FastAPI routes and the Phase 3 multi-provider AI Intelligence Engine (`provider_manager` / `GeminiProvider` / `OpenRouterProvider`).

## Graph Workflow

```
START
  │
  ▼
classify_intent ──(provider failure)──► error_handler ──► END
  │
  ▼ (valid / fallback)
create_plan
  │
  ▼
route_task
  │
  ▼
approval_checkpoint
  │
  ▼
generate_response
  │
  ▼
END
```

1. **`classify_intent`**: Classifies the natural-language request into one of 13 structured `IntentCategory` values, confidence score, `complexity` (`simple` | `complex`), and `requires_planning`. Falls back safely to `unknown` on malformed output.
2. **`create_plan`**: Skips or minimizes planning for simple requests; breaks complex requests into ordered `ExecutionPlanStep` items with dependencies, assigned agent names, `operation_scope`, and `requires_approval`.
3. **`route_task`**: Maps intents and plan steps to proposed Phase 5 agents (`executive_assistant`, `communication`, `calendar_scheduler`, `crm`, `business_intelligence`, `research`, `marketing`) and determines the highest `operation_scope` (`response_only`, `internal_read`, `internal_write`, `external_action`).
4. **`approval_checkpoint`**: Generates `ActionProposal` records for sensitive actions and sets `approval_required=True` / `execution_status="awaiting_approval"`. Never executes or auto-approves external actions.
5. **`generate_response`**: Produces the executive response using the active AI provider while explicitly distinguishing proposed actions from executed ones.
6. **`OrchestratorService` Persistence**: Persists `Conversation` + `Message` rows, `AgentExecutionLog` (including `selected_agents`, `execution_plan`, `approval_status`, `provider`, `model`, `completed_at`), and `ApprovalRequest` rows in MySQL 8.

## API Endpoints

All endpoints require `Authorization: Bearer <token>` and validate business ownership via `get_authorized_business`:

- `POST /api/orchestrator/run` — Execute the orchestration graph for a user prompt.
- `GET /api/orchestrator/executions` — Paginated execution history (`limit`, `offset`).
- `GET /api/orchestrator/executions/{execution_id}` — Execution detail & plan.
- `GET /api/orchestrator/approvals` — Paginated pending/historical approval requests.
- `GET /api/orchestrator/approvals/{approval_id}` — Approval request detail.

## Running Tests

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```

## Adding Specialized Agents in Phase 5

1. Implement each specialized agent under `backend/app/agents/` (e.g. `communication_agent.py`, `calendar_agent.py`).
2. Add agent execution nodes or subgraphs in `backend/app/orchestration/graph.py` after `approval_checkpoint` (gated by verified user approval for sensitive actions).
3. Update `routing_service.py` to dispatch approved steps to the corresponding agent node instead of returning proposal-only output.
