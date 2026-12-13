from __future__ import annotations

import os
import secrets
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url


def configure_and_validate_database() -> str:
    raw_url = os.environ.get("BOARDLY_E2E_DATABASE_URL", "")
    url = make_url(raw_url)
    is_docker_test_database = url.port == 55435 and url.password is None
    is_local_test_database = url.port == 5432 and url.password is not None
    if (
        not url.drivername.startswith("postgresql")
        or url.host not in {"127.0.0.1", "localhost"}
        or not (is_docker_test_database or is_local_test_database)
        or url.database != "boardly_test"
        or (not is_local_test_database and url.username != "boardly")
        or (is_local_test_database and not url.username)
        or url.query
    ):
        raise RuntimeError("Refusing E2E database: target does not match the disposable localhost allowlist.")

    # Discard inherited application configuration before importing Boardly settings.
    allowlist = {"PATH", "SYSTEMROOT", "WINDIR", "TEMP", "TMP"}
    safe_environment = {key: value for key, value in os.environ.items() if key.upper() in allowlist}
    safe_environment.update(
        DATABASE_URL=raw_url,
        BOARDLY_ENV="development",
        BOARDLY_CORS_ORIGINS="http://127.0.0.1:5173",
        BOARDLY_RATE_LIMIT_HMAC_KEY=os.environ.get("BOARDLY_RATE_LIMIT_HMAC_KEY") or secrets.token_hex(32),
    )
    os.environ.clear()
    os.environ.update(safe_environment)

    engine = create_engine(raw_url)
    try:
        with engine.connect() as connection:
            database_name, server_port = connection.execute(
                text("SELECT current_database(), inet_server_port()")
            ).one()
            if database_name != "boardly_test" or server_port != 5432:
                raise RuntimeError("Refusing E2E database: connected database identity did not match the allowlist.")
    finally:
        engine.dispose()

    backend_root = Path(__file__).resolve().parents[1]
    config = Config(str(backend_root / "alembic.ini"))
    config.set_main_option("sqlalchemy.url", raw_url)
    command.upgrade(config, "head")
    return raw_url


if __name__ == "__main__":
    configure_and_validate_database()
    import uvicorn

    uvicorn.run("app.main:app", host="127.0.0.1", port=8000, log_level="warning")
