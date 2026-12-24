# LifeOS

**One AI Assistant to Manage Your Business Day.**

LifeOS is an AI-powered personal executive assistant platform for business owners, startup founders, and executives. It combines a refined Modern Blue SaaS dashboard (porcelain canvas, midnight-navy rail, cobalt-blue accents) with a LangGraph multi-agent orchestration engine, real-time Google Workspace & Tavily integrations, unified communication intelligence, meeting intelligence, spoken Daily Executive Briefings, and approval-controlled business automation.

---

## Table of Contents

1. [Project Overview & Objectives](#1-project-overview--objectives)
2. [Key Features & Specialized AI Agents](#2-key-features--specialized-ai-agents)
3. [System Architecture & Technology Stack](#3-system-architecture--technology-stack)
4. [Folder Structure](#4-folder-structure)
5. [Windows Installation & Setup](#5-windows-installation--setup)
6. [MySQL 8 Database Configuration & Migrations](#6-mysql-8-database-configuration--migrations)
7. [Environment Variable Configuration](#7-environment-variable-configuration)
8. [Running LifeOS Locally](#8-running-lifeos-locally)
9. [Google OAuth & API Setup](#9-google-oauth--api-setup)
10. [API Overview & Authentication](#10-api-overview--authentication)
11. [Approval & Security Workflow](#11-approval--security-workflow)
12. [Testing & Verified Results](#12-testing--verified-results)
13. [Troubleshooting](#13-troubleshooting)

---

## 1. Project Overview & Objectives

LifeOS is designed to reduce an executive's daily operational workload by enabling natural-language coordination across email, calendar, CRM, tasks, research, and meetings without sacrificing security or human oversight.

- **Multi-Agent Orchestration**: Central LangGraph workflow classifies intent, builds dependency-ordered plans, routes to specialized agents, and consolidates results.
- **Multi-Tenant Isolation**: Every workspace record, OAuth token, research report, and execution log is strictly scoped to the authenticated user and authorized business.
- **Human-in-the-Loop Safety**: Sensitive external actions (sending emails, creating/modifying/cancelling calendar events, generating Google Meet links) require explicit user approval bound to an immutable SHA-256 payload hash.

---

## 2. Key Features & Specialized AI Agents

### Seven Specialized AI Agents
| Agent ID | Name | Responsibilities |
|---|---|---|
| `executive_assistant` | Executive Assistant | Daily briefings, task prioritization, overdue task tracking, reminders, and multi-agent coordination |
| `communication` | Communication Agent | Gmail inbox triage, unread/unanswered detection, thread summarization, tone-controlled reply drafting |
| `calendar_scheduler` | Calendar Scheduler | Google Calendar / LifeOS schedule reads, conflict detection, open-slot proposals, Google Meet scheduling |
| `crm` | CRM Agent | Customer & lead tracking, follow-up identification, Google Contacts matching |
| `business_intelligence` | Business Intelligence | Revenue, expense, and operational activity analysis with explicit missing-data reporting |
| `research` | Research Agent | Live web research via Tavily Search API, source deduplication, 10-section cited reports |
| `marketing` | Marketing Agent | Campaign strategies, social content calendars, and promotional drafts (never auto-publishes) |

### Platform Capabilities
- **Unified Communication Inbox** (`/api/communications`): Aggregates Gmail threads, CRM customer interactions, and Google Calendar meeting context with AI priority classification (`critical`, `high`, `normal`, `low`), unanswered-email detection, waiting-duration badges, task/reminder creation, and daily briefings.
- **AI Meeting Intelligence** (`/api/meetings`): Pre-meeting preparation briefs, drag-and-drop/file-upload transcript analysis (`.txt`, `.md`, `.docx`, `.pdf`), decision & action-item extraction, duplicate-safe task creation, and approval-gated follow-up emails.
- **Intelligent Business Automation Engine** (`/api/automations`): Natural-language workflows plus 5 ready-to-use multi-agent templates (`daily_executive_briefing`, `customer_followup`, `meeting_preparation`, `business_performance`, `daily_task_planning`) supporting sequential and parallel execution.
- **Google Workspace Integrations**:
  - **Gmail**: Read inbox, search, sanitize HTML, AI draft/reply/reply-all, and approval-gated send (`gmail.readonly`, `gmail.send`).
  - **Google Calendar & Meet**: Read agenda, conflict detection, AI slot suggestions, and approval-gated create/update/cancel + Google Meet link generation (`calendar.readonly`, `calendar.events`).
  - **Google Drive**: Browse/search files & folders, extract text from Docs/Sheets/Slides/PDF/DOCX/XLSX/TXT, and run AI summaries & Q&A (`drive.readonly`).
  - **Google Contacts**: List/search contacts, detect duplicates, suggest CRM customer matches, and resolve meeting attendees (`contacts.readonly`).
- **Daily Executive Briefing & Voice Assistant** (`/api/dashboard/briefing`, `/api/dashboard/briefing/preferences`): Real-data prioritized briefing on login with Web Speech API `speechSynthesis` playback (play/pause/resume/stop, voice & speed preferences, optional login auto-play) and browser-native `SpeechRecognition` voice input in the AI Assistant.
- **Tasks, Reminders, CRM & Business Intelligence CRUD**:
  - **Tasks & Reminders** (`/api/dashboard/tasks*`, `/api/dashboard/reminders*`): Full CRUD, priorities (`low`, `normal`, `high`, `critical`), overdue detection, search/filter/sort, and Unified Inbox reminder integration.
  - **CRM Customer Management** (`/api/customers*`): Customer directory, interaction history logging, search/filter/sort, AI customer insights, and confirmed Google Contacts import.
  - **Business Intelligence & Financials** (`/api/bi*`): Currency-safe revenue, expense, and operational tracking, monthly/category breakdowns, date-range filtering, and BI Agent Q&A.
- **Live Web Research**: Tavily Search integration with prompt-injection sanitization, numbered citations, and MySQL-persisted reports.

---

## 3. System Architecture & Technology Stack

### Frontend
- **React 18** + **TypeScript** + **Vite 6**
- **Tailwind CSS v4** (Modern Blue SaaS UI with `Manrope`, `Inter`, and `JetBrains Mono` typography)
- **Lucide React** icons

### Backend
- **Python 3.11+** / **FastAPI** / **Pydantic v2**
- **SQLAlchemy 2.x** + **PyMySQL** + **Alembic**
- **MySQL 8.0+** (`InnoDB`, `utf8mb4_unicode_ci`)
- **Authentication & Security**: JWT access/refresh tokens (`PyJWT`), Argon2 password hashing (`argon2-cffi`), encrypted OAuth token storage

### AI & Integrations
- **Google Gemini API** (`google-genai`) & **OpenRouter API** (`httpx`) via unified `ProviderManager`
- **LangGraph** state graph orchestration
- **Tavily Search API** for live web research
- **Document Parsing**: `pypdf`, `python-docx`, `openpyxl`, `python-multipart`

---

## 4. Folder Structure

```text
lifeos-starter/
├── .gitignore                  # Excludes .env, .venv/, node_modules/, dist/, credentials
├── README.md
├── backend/
│   ├── .env.example            # Backend environment variable template
│   ├── alembic.ini
│   ├── requirements.txt
│   ├── alembic/
│   │   ├── env.py
│   │   └── versions/           # 0001_initial_schema .. 0004_research_reports
│   ├── app/
│   │   ├── main.py             # FastAPI entrypoint
│   │   ├── agents/             # base + 7 specialized agents
│   │   ├── ai/                 # Gemini & OpenRouter providers, AIService, ProviderManager
│   │   ├── api/                # JWT dependencies and REST route modules
│   │   ├── automation/         # Workflow templates & AutomationEngineService
│   │   ├── communications/     # Unified Inbox adapters (Gmail, CRM, Calendar) & intelligence
│   │   ├── core/               # Settings, JWT/OAuth state, encryption helpers
│   │   ├── db/                 # SQLAlchemy engine & session
│   │   ├── integrations/       # Google OAuth, Gmail, Calendar/Meet, Drive, Contacts
│   │   ├── meetings/           # Meeting preparation, transcript analysis, follow-ups
│   │   ├── models/             # SQLAlchemy 2.x models (16 tables)
│   │   ├── orchestration/      # LangGraph state, nodes, execution & approval services
│   │   ├── research/           # Tavily provider, source extractor, citation & report service
│   │   ├── schemas/            # Core auth, business, and dashboard schemas
│   │   └── services/           # Business & dashboard services
│   └── tests/                  # Pytest integration & unit suites (73 tests)
└── frontend/
    ├── .env.example            # Frontend environment variable template
    ├── package.json
    └── src/
        ├── App.tsx
        ├── api/client.ts       # Typed fetch client with automatic JWT refresh
        ├── types/lifeos.ts     # TypeScript domain interfaces
        └── components/
            ├── AssistantPanel.tsx
            ├── AuthView.tsx
            ├── AutomationWorkspace.tsx
            ├── CalendarSection.tsx
            ├── ContactsSection.tsx
            ├── DriveSection.tsx
            ├── GmailSection.tsx
            ├── LandingView.tsx
            ├── MeetingIntelligenceSection.tsx
            ├── MetricCard.tsx
            ├── OverviewWidgets.tsx
            ├── ResearchSection.tsx
            ├── SectionViews.tsx
            ├── Sidebar.tsx
            ├── Topbar.tsx
            └── UnifiedInboxSection.tsx
```

---

## 5. Windows Installation & Setup

### Prerequisites
- **Node.js** 20+
- **Python** 3.11+
- **MySQL** 8.0+

---

## 6. MySQL 8 Database Configuration & Migrations

Start your MySQL 8 server and create the `lifeos` database with `utf8mb4` encoding:

```sql
CREATE DATABASE IF NOT EXISTS lifeos
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
```

Set up the Python virtual environment and run Alembic migrations:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

Edit `backend/.env` with your MySQL credentials and secrets, then apply all migrations (`20261223_0001` through `20261223_0004`):

```powershell
.\.venv\Scripts\alembic.exe upgrade head
```

---

## 7. Environment Variable Configuration

> **Security Note**: Never commit `.env` files or real credentials. `.gitignore` explicitly ignores `.env` and `.env.*` while keeping `.env.example` tracked.

### Backend (`backend/.env.example`)
| Variable | Purpose |
|---|---|
| `DATABASE_URL` | MySQL 8 connection string (`mysql+pymysql://USERNAME:PASSWORD@localhost:3306/lifeos?charset=utf8mb4`) |
| `CORS_ORIGINS` | Allowed frontend origin(s), e.g. `http://localhost:5173` |
| `JWT_SECRET_KEY` | Strong random secret used to sign JWT access/refresh/state tokens |
| `JWT_ALGORITHM` | JWT signing algorithm (default `HS256`) |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Access token TTL in minutes (default `30`) |
| `REFRESH_TOKEN_EXPIRE_DAYS` | Refresh token TTL in days (default `7`) |
| `GEMINI_API_KEY` | Google Gemini API key (backend-only) |
| `GEMINI_MODEL` | Default Gemini model (e.g. `gemini-2.5-flash`) |
| `OPENROUTER_API_KEY` | Optional OpenRouter API key (backend-only) |
| `OPENROUTER_MODEL` | Default OpenRouter model (e.g. `openai/gpt-4o-mini`) |
| `DEFAULT_AI_PROVIDER` | Primary AI provider (`gemini` or `openrouter`) |
| `GOOGLE_CLIENT_ID` | Google Cloud OAuth 2.0 Web Client ID |
| `GOOGLE_CLIENT_SECRET` | Google Cloud OAuth 2.0 Web Client Secret |
| `GOOGLE_REDIRECT_URI` | `http://localhost:8000/api/integrations/google/callback` |
| `INTEGRATIONS_ENCRYPTION_KEY` | Secret key used to encrypt OAuth tokens at rest in MySQL |
| `FRONTEND_BASE_URL` | Frontend redirect base URL (`http://localhost:5173`) |
| `TAVILY_API_KEY` | Tavily Search API key for live web research |

### Frontend (`frontend/.env.example`)
- `VITE_API_BASE_URL` (optional; defaults to `/api` which Vite proxies to `http://127.0.0.1:8000`).

---

## 8. Running LifeOS Locally

### Terminal 1 — FastAPI Backend
```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```
Interactive API docs: `http://127.0.0.1:8000/docs`

### Terminal 2 — React + Vite Frontend
```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```
Open `http://localhost:5173` in your browser.

---

## 9. Google OAuth & API Setup

1. Open [Google Cloud Console](https://console.cloud.google.com/) and select or create your project.
2. Enable the APIs required for your connected integrations:
   - **Gmail API**
   - **Google Calendar API**
   - **Google Drive API**
   - **Google People API** (for Google Contacts)
3. Configure the **OAuth consent screen** (add your Google account under **Test users** if the app is in Testing mode).
4. Create an **OAuth 2.0 Client ID** (Application type: **Web application**):
   - **Authorized JavaScript origins**: `http://localhost:5173`, `http://localhost:8000`
   - **Authorized redirect URIs**: `http://localhost:8000/api/integrations/google/callback`
5. Add `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REDIRECT_URI` to `backend/.env`.

### Incremental OAuth Scopes Used
- Gmail Read: `https://www.googleapis.com/auth/gmail.readonly`
- Gmail Send: `https://www.googleapis.com/auth/gmail.send`
- Calendar Read: `https://www.googleapis.com/auth/calendar.readonly`
- Calendar Write & Google Meet: `https://www.googleapis.com/auth/calendar.events`
- Drive Read: `https://www.googleapis.com/auth/drive.readonly`
- Contacts Read: `https://www.googleapis.com/auth/contacts.readonly`

---

## 10. API Overview & Authentication

All protected routes require `Authorization: Bearer <access_token>` and validate business ownership via `get_authorized_business` (`?business_id=...`).

- **Health & Auth**: `/api/health`, `/api/auth/register`, `/api/auth/login`, `/api/auth/refresh`, `/api/auth/me`
- **Businesses, Dashboard, Tasks & Reminders**: `/api/businesses`, `/api/dashboard/overview`, `/api/dashboard/tasks*`, `/api/dashboard/reminders*`, `/api/dashboard/briefing*`
- **CRM & Business Intelligence**: `/api/customers*`, `/api/bi/activities*`, `/api/bi/summary`, `/api/bi/analyze`
- **AI & Orchestration**: `/api/ai/*`, `/api/agents/*`, `/api/orchestrator/*`
- **Automations**: `/api/automations/templates`, `/api/automations/run`, `/api/automations/executions`, `/api/automations/approvals/*`
- **Unified Inbox**: `/api/communications`, `/api/communications/summary`, `/api/communications/priority`, `/api/communications/briefing`, `/api/communications/prioritize`, `/api/communications/{id}/analyze|task|reminder|followup-draft`
- **Meetings**: `/api/meetings/upcoming`, `/api/meetings/{id}/prepare`, `/api/meetings/analyze`, `/api/meetings/analyze-upload`, `/api/meetings/history`, `/api/meetings/summaries/{id}`, `/api/meetings/action-items/task`, `/api/meetings/followup-draft`
- **Research**: `/api/research/search`, `/api/research/report`, `/api/research/history`, `/api/research/reports/{id}`
- **Google Integrations**: `/api/integrations/google/*` (Gmail, Calendar/Meet, Drive, Contacts)

---

## 11. Approval & Security Workflow

1. **Draft / Proposal Generation**: Agents and services prepare drafts or action proposals without executing external writes.
2. **Pending ApprovalRecord**: Requests create a `pending` row in `approval_requests` bound to a canonical SHA-256 hash (`draft_hash` or `action_hash`) and `expected_etag` (for Calendar updates/cancellations).
3. **Explicit User Decision**:
   - **Approve**: Verifies payload hash has not changed (`409 Conflict` if modified), prevents duplicate execution (`409 Conflict` if already executed), verifies OAuth scope (`403`), executes against Google API, and logs to `agent_execution_logs`.
   - **Reject**: Marks the request `rejected` with no external side effects.
4. **Untrusted Data Protection**: Webpage excerpts, emails, Drive documents, and meeting transcripts are sanitized (`sanitize_untrusted_text`) and delimited as untrusted data in AI prompts.

---

## 12. Testing & Verified Results

### Backend Test Suite
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```
**Latest Verified Result**: **73 passed, 0 failed** across `test_agents.py`, `test_automation_engine.py`, `test_bi_management.py`, `test_calendar_integration.py`, `test_calendar_management.py`, `test_contacts_integration.py`, `test_crm_management.py`, `test_dashboard_real_data.py`, `test_drive_integration.py`, `test_email_prioritization_and_followup.py`, `test_executive_briefing.py`, `test_gmail_integration.py`, `test_gmail_send.py`, `test_google_meet_integration.py`, `test_meeting_intelligence.py`, `test_orchestration.py`, `test_research_integration.py`, `test_tasks_and_reminders.py`, and `test_unified_inbox.py`. *(External Google/Tavily/LLM calls in automated tests use deterministic mocks; MySQL 8 persistence and isolation run against the live local database.)*

### Frontend TypeScript & Production Build
```powershell
cd frontend
npm run build
```
**Latest Verified Result**: `tsc -b && vite build` **passed** (`exit code 0`, `1601 modules transformed`).

---

## 13. Troubleshooting

- **HTTP 503 / `database.status: disconnected`**: Ensure the MySQL 8 service (`MySQL80`) is running on port `3306`, the `lifeos` database exists, and `DATABASE_URL` in `backend/.env` has valid credentials.
- **`caching_sha2_password` authentication error**: Install `cryptography` (`pip install cryptography`) or configure a `mysql_native_password` user for local development.
- **Special characters in MySQL password**: URL-encode special characters (e.g., `@` -> `%40`) in `DATABASE_URL`. `alembic/env.py` automatically escapes `%` for `configparser`.
- **Alembic rollback**: Run `.\.venv\Scripts\alembic.exe downgrade -1` (only on development databases without production data).
- **Google OAuth `redirect_uri_mismatch` / `access_denied`**: Verify `http://localhost:8000/api/integrations/google/callback` is registered in Google Cloud Console and your Google account is listed as a Test User.
