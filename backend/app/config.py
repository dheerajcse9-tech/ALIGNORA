"""Settings come from environment variables (12-factor). Nothing secret is hard-coded."""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    adaption_api_key: str = ""
    adaption_base_url: str = "https://api.prod.adaptionlabs.ai/api/v1"
    model_a: str = "gemma-4-31b-it"  # extracts (Google family)
    model_b: str = "deepseek-v4-flash"  # verifies (DeepSeek family), different lab; extractor backup
    model_c: str = "glm-5.3-flash"  # backup verifier (Zhipu family)
    allowed_origins: str = "http://localhost:5173"
    # Optional regex for extra origins, e.g. Vercel preview URLs: https://alignora-.*\.vercel\.app
    allowed_origin_regex: str | None = None
    # Accounts (FR-16): SQLite file on a laptop; Neon Postgres online (postgresql://...).
    database_url: str = "sqlite:///./alignora.db"
    cookie_secure: bool = True  # False only for local http testing
    session_days: int = 30
    max_chars: int = 15000
    llm_timeout_s: float = 45.0
    # Adaption: 25 calls/minute per key for all models together. Keep a little margin.
    llm_requests_per_minute: int = 24
    llm_queue_max_s: float = 40.0  # wait at most this long for a free slot, then show a partial result
    rate_limit_per_minute: int = 12

    @property
    def origins(self) -> list[str]:
        return [o.strip() for o in self.allowed_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
