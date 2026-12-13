from __future__ import annotations

import os
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv


DEVELOPMENT_ORIGINS = (
    "http://localhost:5173",
    "http://127.0.0.1:5173",
)


@dataclass(frozen=True)
class Settings:
    environment: str
    allowed_origins: tuple[str, ...]
    session_cookie_name: str
    cookie_secure: bool
    rate_limit_hmac_key: str | None = field(repr=False)
    resend_api_key: str | None = field(repr=False)
    email_from_address: str | None
    public_app_url: str | None


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    # Fail closed when deployment mode is not explicitly declared.
    environment = os.environ.get("BOARDLY_ENV", "production").strip().lower()
    if environment not in {"development", "production"}:
        raise RuntimeError("BOARDLY_ENV must be either development or production.")
    if environment == "development":
        repository_root = Path(__file__).resolve().parents[3]
        load_dotenv(repository_root / ".env", override=False)
    configured_origins = os.environ.get("BOARDLY_CORS_ORIGINS")
    if configured_origins is None:
        origins = () if environment == "production" else DEVELOPMENT_ORIGINS
    else:
        origins = tuple(
            origin.strip().rstrip("/")
            for origin in configured_origins.split(",")
            if origin.strip()
        )
    if "*" in origins:
        raise RuntimeError("Wildcard origins are not allowed for Boardly CORS.")

    if environment == "production":
        cookie_name = "__Host-boardly_session"
        secure = True
    else:
        cookie_name = "boardly_session_dev"
        secure = False

    return Settings(
        environment,
        origins,
        cookie_name,
        secure,
        os.environ.get("BOARDLY_RATE_LIMIT_HMAC_KEY"),
        os.environ.get("BOARDLY_RESEND_API_KEY"),
        os.environ.get("BOARDLY_EMAIL_FROM"),
        os.environ.get("BOARDLY_PUBLIC_APP_URL"),
    )
