from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "LifeOS API"
    app_version: str = "0.3.0"
    app_env: str = "development"
    api_v1_prefix: str = "/api/v1"
    database_url: str = "mysql+pymysql://root:your_password@localhost:3306/lifeos?charset=utf8mb4"
    cors_origins: list[str] | str = ["http://localhost:5173", "http://127.0.0.1:5173"]

    jwt_secret_key: str = "dev-lifeos-phase2-secret-key-change-before-production"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 30
    refresh_token_expire_days: int = 7

    # Phase 3: AI Intelligence Engine
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"
    openrouter_api_key: str = ""
    openrouter_model: str = "openai/gpt-4o-mini"
    default_ai_provider: str = "gemini"
    ai_request_timeout_seconds: float = 45.0
    ai_max_retries: int = 2

    # Phase 6: Google OAuth 2.0 (Gmail Integration)
    google_client_id: str = ""
    google_client_secret: str = ""
    google_redirect_uri: str = "http://localhost:8000/api/integrations/google/callback"
    integrations_encryption_key: str = ""
    frontend_base_url: str = "http://localhost:5173"

    # Phase 6 Step 3: Live Web Research (Tavily)
    tavily_api_key: str = ""
    tavily_timeout_seconds: float = 20.0
    tavily_max_results: int = 8

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    @field_validator("cors_origins", mode="before")
    @classmethod
    def parse_cors_origins(cls, value: list[str] | str) -> list[str]:
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value


settings = Settings()
