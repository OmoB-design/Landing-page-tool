"""Worker settings, read from the environment and services/worker/.env (pydantic-settings)."""

from functools import lru_cache

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # Supabase (D32, D43)
    supabase_url: str = "http://127.0.0.1:54321"
    supabase_secret_key: str = ""
    database_url: str = "postgresql://postgres:postgres@127.0.0.1:54322/postgres"

    # Providers (paid; D13-D16). Keys come from .env; mock mode is the default (D15, D31).
    anthropic_api_key: str = ""
    fal_key: str = ""
    lp_model_copy: str = "claude-sonnet-5-5"
    lp_model_vision: str = "claude-sonnet-5-5"
    lp_model_analysis: str = "claude-sonnet-5-5"
    lp_model_agent: str = "claude-sonnet-5-5"
    lp_model_fast: str = "claude-haiku-5-5"
    lp_fal_t2i_model: str = "fal-ai/nano-banana-pro"
    lp_fal_edit_model: str = "fal-ai/nano-banana-pro/edit"
    lp_mock_llm: bool = True
    lp_mock_images: bool = True
    # The client review link (B3.6, D119): tokens are made from a link's id with this secret, so
    # none is stored. Without it, client links can't be made or opened.
    lp_share_secret: str = ""
    # Shopify CLI for editable pages' theme files (B4.2, D121): the command to run.
    lp_shopify_cli: str = "shopify"
    lp_provider_lock_minutes: float = 10.0
    # One Lander request's budget (B3.1f, D114): it stops at whichever comes first.
    lp_agent_max_rounds: int = 30
    lp_agent_max_usd: float = 1.0
    lp_agent_max_seconds: float = 300.0

    # Page fetching. Private and local addresses are always refused (SSRF guard), except in tests.
    lp_allow_private_fetch: bool = False
    lp_fetch_timeout_seconds: float = 20.0
    lp_fetch_max_bytes: int = 6_000_000
    # The residential proxy for the fetch ladder's last step (BUILD_SPEC §8.4, D4): used only
    # for orgs whose proxy_fetch_enabled flag is on. Off when empty (the default).
    # Form: http://user:password@host:port
    lp_fetch_proxy: str = ""

    # Publishing (BUILD_SPEC §12, D87). Clones under this residue score are blocked (D28).
    lp_residue_min_score: int = 85
    # Shopify Admin GraphQL (B1.5b, D90): the current stable version, as Shopify names it.
    shopify_api_version: str = "2026-10"
    # Split tests (B8.1a, D151): the worker API's public address (the Railway API service), where
    # a brand's site forwards its test counts (`/_lp/e` → `<this>/t`). Without it, tests can't
    # start. Live: https://landing-page-tool-production.up.railway.app
    lp_public_api_url: str = ""

    # Job loop (BUILD_SPEC §6.1)
    lp_worker_concurrency: int = 3
    lp_org_concurrency: int = 2
    lp_heartbeat_seconds: float = 10.0
    lp_stale_after_seconds: float = 90.0
    lp_poll_seconds: float = 1.0
    # The queue this worker's jobs go into and come from (D85): 'main' live and on a developer's
    # machine; the tests set their own, so the live worker never runs their jobs.
    lp_job_queue: str = "main"
    # Hourly caps per workspace on starting work (B1.6c, D94); 0 = no cap.
    lp_limit_builds_per_hour: int = 20
    lp_limit_redrafts_per_hour: int = 60
    lp_limit_intake_per_hour: int = 60
    lp_limit_publishes_per_hour: int = 30
    lp_limit_exports_per_hour: int = 60
    lp_limit_clones_per_hour: int = 30
    lp_limit_analyses_per_hour: int = 30
    lp_limit_images_per_hour: int = 30
    lp_limit_agent_per_hour: int = 40  # Buddy requests (B15.0, D161)
    lp_limit_page_fixes_per_hour: int = 100  # phone fixes and offer changes (B15.0, D161)
    # The most a workspace spends on AI in a day (UTC) before paid steps stop (B15.0, D161);
    # orgs.settings.daily_ai_limit_usd overrides it for one workspace. 0 = no ceiling.
    lp_daily_ai_limit_usd: float = 20.0

    log_level: str = "info"

    @field_validator("shopify_api_version")
    @classmethod
    def _shopify_version(cls, value: str) -> str:
        # A blank SHOPIFY_API_VERSION (the old .env had one) means the default.
        return value.strip() or "2026-10"

    @property
    def jwks_url(self) -> str:
        return f"{self.supabase_url.rstrip('/')}/auth/v1/.well-known/jwks.json"

    @property
    def jwt_issuer(self) -> str:
        return f"{self.supabase_url.rstrip('/')}/auth/v1"


@lru_cache
def get_settings() -> Settings:
    return Settings()
