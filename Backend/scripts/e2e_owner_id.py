from __future__ import annotations

import os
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
        raise RuntimeError("Refusing E2E lookup: database target is not the disposable localhost database.")
    email = sys.stdin.readline().strip().lower()
    if not email.endswith("@example.test") or "\n" in email:
        raise RuntimeError("Refusing E2E lookup: only a synthetic test account is allowed.")

    engine = create_engine(raw_url)
    try:
        with engine.connect() as connection:
            database_name, server_port = connection.execute(
                text("SELECT current_database(), inet_server_port()")
            ).one()
            if database_name != "boardly_test" or server_port != 5432:
                raise RuntimeError("Refusing E2E lookup: database identity did not match the allowlist.")
            owner_id = connection.execute(
                text("SELECT owners.id::text FROM owners JOIN users ON users.id = owners.user_id WHERE users.email = :email"),
                {"email": email},
            ).scalar_one_or_none()
            if owner_id is None:
                raise RuntimeError("The synthetic account did not resolve to exactly one owner.")
            print(owner_id)
    finally:
        engine.dispose()


if __name__ == "__main__":
    main()
