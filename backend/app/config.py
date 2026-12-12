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
    # FR-35 Google sign-in: both keys set → the "Continue with Google" button appears. Secret only in env vars.
    google_client_id: str = ""
    google_client_secret: str = ""
    # The site's public address (the Vercel URL). Empty → the first ALLOWED_ORIGINS entry.
    public_url: str = ""
    # Google's addresses. Changed only to point local browser tests at a fake Google.
    google_auth_url: str = "https://accounts.google.com/o/oauth2/v2/auth"
    google_token_url: str = "https://oauth2.googleapis.com/token"
    # FR-36: look up the email's domain in DNS at sign-up (off in tests: no network there)
    email_dns_check: bool = True
    # FR-24 real emails through Resend. Both set → emails are sent; either empty → every feature works without them.
    resend_api_key: str = ""
    email_from: str = ""  # e.g. "ALIGNORA <hello@your-domain>": the domain must be verified in Resend
    resend_url: str = "https://api.resend.com/emails"
    # FR-43 payments in Razorpay TEST MODE: both set and the key id starts with rzp_test_ → Pro can be bought.
    # Live keys are refused. The secret lives only in env vars.
    razorpay_key_id: str = ""
    razorpay_key_secret: str = ""
    razorpay_url: str = "https://api.razorpay.com/v1"  # changed only to point local browser tests at a fake

    @property
    def origins(self) -> list[str]:
        return [o.strip() for o in self.allowed_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
