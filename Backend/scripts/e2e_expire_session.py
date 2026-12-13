from __future__ import annotations

import os
import secrets
import sys

from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url


def main() -> None:
    raw_url = os.environ.get("BOARDLY_E2E_DATABASE_URL", "")
    url = make_url(raw_url)
    is_docker_test_database = url.port == 55435 and url.password is None
    is_local_test_database = url.port == 5432 and url.password is not None
    if (
        url.drivername != "postgresql+psycopg"
        or url.host not in {"127.0.0.1", "localhost"}
        or not (is_docker_test_database or is_local_test_database)
        or url.database != "boardly_test"
        or (not is_local_test_database and url.username != "boardly")
        or (is_local_test_database and not url.username)
        or url.query
    ):
        raise RuntimeError("Refusing E2E session update: database target is not the disposable localhost database.")
    digest = sys.stdin.readline().strip()
    if len(digest) != 64 or any(char not in "0123456789abcdef" for char in digest):
        raise RuntimeError("Refusing E2E session update: expected a SHA-256 digest.")

    engine = create_engine(raw_url)
    try:
        with engine.begin() as connection:
            database_name, server_port = connection.execute(
                text("SELECT current_database(), inet_server_port()")
            ).one()
            if database_name != "boardly_test" or server_port != 5432:
                raise RuntimeError("Refusing E2E session update: database identity did not match the allowlist.")
            result = connection.execute(
                text("UPDATE sessions SET idle_expires_at = now() - interval '1 second' WHERE token_hash = :digest"),
                {"digest": digest},
            )
            if result.rowcount != 1:
                raise RuntimeError("E2E session expiry update did not target exactly one session.")
    finally:
        engine.dispose()


if __name__ == "__main__":
    main()
