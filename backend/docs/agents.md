# LifeOS Phase 5: Specialized AI Agents

## 1. Agent Architecture

All specialized agents live under `backend/app/agents/` and share a common framework in `backend/app/agents/base/`:

- **`BaseAgent`** (`base/base_agent.py`): Defines `agent_id`, `name`, `description`, `supported_intents`, `capabilities`, `system_prompt`, `default_scope`, permission validation (`validate_permissions`), LLM helper (`_call_llm` reusing `provider_manager`), and `run()` with timing and error isolation.
- **`AgentContext`** (`base/agent_context.py`): Carries the authenticated `db`, `user_id`, `business_id`, `conversation_id`, `execution_id`, `provider`, `model`, and `UserPermission` (`role`, `can_approve_sensitive_actions`, `allowed_agents`). Identity is always sourced from JWT auth + `get_authorized_business`.
- **`AgentInput` & `AgentMetadata`** (`base/agent_schemas.py`): Validated Pydantic input/metadata schemas, including `dependency_outputs` from upstream steps.
- **`AgentResult`** (`base/agent_result.py`): Validated output schema containing `status`, `operation_scope`, `summary`, `data`, `proposed_actions`, `approval_required`, `error_message`, and `duration_ms`.
- **`AgentRegistry`** (`base/agent_registry.py`): Centralized registry preventing duplicate `agent_id` registration and supporting lookup by ID or supported intent.

## 2. The Seven Specialized Agents

| Agent ID | Name | Primary Intents | Data Sources |
| --- | --- | --- | --- |
| `executive_assistant` | Executive Assistant | `daily_briefing`, `task_management`, `task_prioritization`, `reminder_management`, `general_question`, `multi_step_workflow`, `unknown` | `tasks`, `reminders`, `business_activities` |
| `communication` | Communication Agent | `email_management` | User/agent context (drafting & triage; Gmail in Phase 6) |
| `calendar_scheduler` | Calendar Scheduler | `calendar_management` | `calendar_events` (overlap conflict detection) |
| `crm` | CRM Agent | `customer_management` | `customers`, `customer_interactions` |
| `business_intelligence` | Business Intelligence Agent | `business_analysis` | `business_activities`, `tasks` (no fabricated metrics) |
| `research` | Research Agent | `research` | Structured research & user-provided context (no fake web claims) |
| `marketing` | Marketing Agent | `marketing` | Content plans & promotional drafts (no external publishing) |

## 3. LangGraph Integration

`backend/app/orchestration/graph.py` executes:

`START → classify_intent → create_plan → route_task → execute_agents → approval_checkpoint → generate_response → END`

- `execute_agents` topologically orders plan steps by `depends_on` (with a 10-step loop guard), runs each registered agent, passes `dependency_outputs` downstream, records `"unavailable"` if an agent is missing, and aggregates partial failures into `partially_completed`.
- `approval_checkpoint` collects `proposed_actions` emitted by agents and creates `pending` `ApprovalRequest` rows in MySQL.

## 4. Database Access & Isolation

Every agent service queries MySQL 8 using `context.business_id` (validated by `get_authorized_business`) and respects `UserPermission.allowed_agents`. `AgentExecutionLog.agent_results` persists the step-level execution timeline.

## 5. Approval Rules

- `response_only` and `internal_read` execute safely without approval.
- `external_action` (sending emails, booking external appointments, publishing marketing content) never executes in Phase 5; agents emit `AgentProposedAction(requires_approval=True)` and `ApprovalRequest` rows remain `pending`.

## 6. API Endpoints

- `GET /api/agents` — List all registered agents and metadata.
- `GET /api/agents/{agent_id}` — Retrieve metadata for a specific agent.
- `GET /api/agents/{agent_id}/capabilities` — Retrieve supported intents and capabilities.
- `POST /api/orchestrator/run` — Execute the LangGraph workflow + specialized agents.
- `GET /api/orchestrator/executions` & `GET /api/orchestrator/executions/{execution_id}` — Inspect execution logs including `agent_results`.

## 7. Adding Another Agent

1. Create `backend/app/agents/<new_agent>/` with `prompts.py`, `service.py`, `agent.py`, and `__init__.py`.
2. Subclass `BaseAgent`, define `agent_id`, `supported_intents`, `capabilities`, and implement `async def execute(context, agent_input) -> AgentResult`.
3. Register the agent in `backend/app/agents/__init__.py` (`register_default_agents()`).

## 8. Testing

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```
