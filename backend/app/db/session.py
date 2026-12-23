from fastapi import HTTPException, status
from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from app.core.config import settings

engine: Engine | None = None
_db_init_error: str | None = None

try:
    connect_args = {"connect_timeout": 5} if settings.database_url.startswith("mysql") else {}
    engine = create_engine(
        settings.database_url,
        pool_pre_ping=True,
        pool_size=5,
        max_overflow=10,
        pool_recycle=1800,
        connect_args=connect_args,
    )
    SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)
except (ImportError, Exception) as exc:
    _db_init_error = f"{exc.__class__.__name__}: {exc}"
    SessionLocal = sessionmaker(autoflush=False, autocommit=False)


class Base(DeclarativeBase):
    pass


def get_db():
    if engine is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="MySQL database driver/connection is unavailable",
        )
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def check_database_health() -> dict[str, str]:
    """Check MySQL 8 connectivity without crashing when offline."""
    if engine is None:
        return {
            "status": "disconnected",
            "engine": "mysql",
            "detail": _db_init_error or "Database engine not initialized",
        }
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        return {"status": "connected", "engine": "mysql"}
    except SQLAlchemyError as exc:
        return {
            "status": "disconnected",
            "engine": "mysql",
            "detail": exc.__class__.__name__,
        }
