# LifeOS

**One AI Assistant to Manage Your Business Day.**

Phase 2 foundation: React + Vite + TypeScript + Tailwind CSS executive dashboard, FastAPI backend, MySQL 8 database with SQLAlchemy 2.x + Alembic migrations, Argon2 password hashing, JWT authentication, and multi-user/business data isolation.

## Requirements

- **Node.js** 20+
- **Python** 3.11+
- **MySQL** 8.0+

## 1. MySQL 8 Database Setup

Start your MySQL 8 server and create the `lifeos` database with `utf8mb4` encoding:

```sql
CREATE DATABASE IF NOT EXISTS lifeos
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
```

## 2. Backend Setup & Migrations

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

Edit `backend/.env` and set your MySQL 8 credentials and a strong `JWT_SECRET_KEY`:

```env
DATABASE_URL=mysql+pymysql://USERNAME:PASSWORD@localhost:3306/lifeos?charset=utf8mb4
JWT_SECRET_KEY=replace-with-a-long-random-secret
```

Run Alembic migrations to create all 15 tables:

```powershell
alembic upgrade head
```

Start the FastAPI backend:

```powershell
uvicorn app.main:app --reload --port 8000
```

API docs: `http://127.0.0.1:8000/docs`

## 3. Frontend Setup

Open another terminal:

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```

Open the URL printed by Vite (normally `http://localhost:5173`). Vite proxies `/api` requests to `http://127.0.0.1:8000`.

## Troubleshooting

- **HTTP 503 / `database.status: disconnected`**: Ensure the MySQL 8 service (`MySQL80`) is running on port `3306`, the `lifeos` database exists, and `DATABASE_URL` in `backend/.env` has valid credentials.
- **`caching_sha2_password` authentication error**: If your MySQL 8 user uses `caching_sha2_password`, either install `cryptography` (`pip install cryptography`) or configure a dedicated `mysql_native_password` user for local dev.
- **Alembic migration rollback**: Run `alembic downgrade -1` (only on development databases without production data).
