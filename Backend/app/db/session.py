from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import Engine, create_engine
from sqlalchemy.engine import URL, make_url
from sqlalchemy.orm import sessionmaker


def get_database_url() -> URL:
    database_url = os.environ.get("DATABASE_URL")
    if database_url:
        return _normalize_database_url(database_url)

    if os.environ.get("BOARDLY_ENV", "production").strip().lower() == "development":
        repository_root = Path(__file__).resolve().parents[3]
        load_dotenv(repository_root / ".env", override=False)

    database_parts = {
        key: os.environ.get(f"BOARDLY_DB_{key}")
        for key in ("HOST", "PORT", "NAME", "USER", "PASSWORD")
    }
    configured_parts = {key: value for key, value in database_parts.items() if value}

    if configured_parts:
        missing_parts = sorted(set(database_parts) - set(configured_parts))
        if missing_parts:
            missing = ", ".join(f"BOARDLY_DB_{key}" for key in missing_parts)
            raise RuntimeError(f"Database configuration is incomplete: {missing}.")
        try:
            port = int(database_parts["PORT"])
        except (TypeError, ValueError) as error:
            raise RuntimeError("BOARDLY_DB_PORT must be a valid port number.") from error
        if not 1 <= port <= 65535:
            raise RuntimeError("BOARDLY_DB_PORT must be between 1 and 65535.")

        return URL.create(
            drivername="postgresql+psycopg",
            username=database_parts["USER"],
            password=database_parts["PASSWORD"],
            host=database_parts["HOST"],
            port=port,
            database=database_parts["NAME"],
        )

    database_url = os.environ.get("DATABASE_URL")
    if not database_url:
        raise RuntimeError(
            "Set DATABASE_URL or all BOARDLY_DB_HOST, BOARDLY_DB_PORT, "
            "BOARDLY_DB_NAME, BOARDLY_DB_USER, and BOARDLY_DB_PASSWORD values."
        )

    return _normalize_database_url(database_url)


def _normalize_database_url(database_url: str) -> URL:
    url = make_url(database_url)
    if url.drivername in {"postgres", "postgresql"}:
        url = url.set(drivername="postgresql+psycopg")
    return url


@lru_cache(maxsize=1)
def get_engine() -> Engine:
    return create_engine(get_database_url(), pool_pre_ping=True)


@lru_cache(maxsize=1)
def get_session_factory() -> sessionmaker:
    return sessionmaker(bind=get_engine(), expire_on_commit=False)


def get_db():
    with get_session_factory()() as session:
        yield session
