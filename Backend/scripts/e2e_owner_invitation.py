from __future__ import annotations

import hashlib
import os
import secrets
import sys
from datetime import datetime, timedelta, timezone
from uuid import uuid4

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
        raise RuntimeError("Refusing E2E invitation: database target is not the disposable localhost database.")

    email = sys.stdin.readline().strip().lower()
    if not email.endswith("@example.test") or "\n" in email:
        raise RuntimeError("Refusing E2E invitation: only a synthetic test account is allowed.")

    raw_token = secrets.token_urlsafe(32)
    now = datetime.now(timezone.utc)
    engine = create_engine(raw_url)
    try:
        with engine.begin() as connection:
            database_name, server_port = connection.execute(
                text("SELECT current_database(), inet_server_port()")
            ).one()
            if database_name != "boardly_test" or server_port != 5432:
                raise RuntimeError("Refusing E2E invitation: database identity did not match the allowlist.")
            connection.execute(
                text(
                    "INSERT INTO owner_invitations "
                    "(id, email, token_hash, created_at, expires_at) "
                    "VALUES (:id, :email, :token_hash, :created_at, :expires_at)"
                ),
                {
                    "id": str(uuid4()),
                    "email": email,
                    "token_hash": hashlib.sha256(raw_token.encode("ascii")).hexdigest(),
                    "created_at": now,
                    "expires_at": now + timedelta(hours=24),
                },
            )
            print(raw_token)
    finally:
        engine.dispose()


if __name__ == "__main__":
    main()
