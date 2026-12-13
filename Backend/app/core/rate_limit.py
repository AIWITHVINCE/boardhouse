from __future__ import annotations

import hashlib
import hmac
import math
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy import case, delete, func, select, text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core.settings import get_settings
from app.db.models import LoginAttempt


WINDOW = timedelta(minutes=15)
RECORD_RETENTION = timedelta(hours=24)
ACCOUNT_FAILURE_LIMIT = 5
SOURCE_FAILURE_LIMIT = 30


def limiter_key(key_type: str, value: str) -> str:
    secret = get_settings().rate_limit_hmac_key
    if secret is None or len(secret.encode("utf-8")) < 32:
        raise HTTPException(
            status_code=503,
            detail="Authentication is temporarily unavailable.",
            headers={"Retry-After": "60"},
        )
    message = (key_type + ":" + value).encode("utf-8")
    return hmac.new(secret.encode("utf-8"), message, hashlib.sha256).hexdigest()


def account_key(email: str) -> str:
    return limiter_key("account", email.strip().lower())


def source_key(source: str) -> str:
    return limiter_key("source", source or "unknown")


def registration_account_key(email: str) -> str:
    return limiter_key("registration_account", email.strip().lower())


def registration_source_key(source: str) -> str:
    return limiter_key("registration_source", source or "unknown")


def _lock_value(key_type: str, digest: str) -> int:
    value = hashlib.sha256((key_type + ":" + digest).encode()).digest()[:8]
    return int.from_bytes(value, byteorder="big", signed=True)


def _lock_keys(db: Session, keys: list[tuple[str, str]]) -> None:
    # Serialize the first request too, before the corresponding rows exist.
    for lock_id in sorted(_lock_value(kind, digest) for kind, digest in keys):
        db.execute(select(func.pg_advisory_xact_lock(lock_id)))


def check_login_allowed(
    db: Session,
    account_digest: str,
    source_digest: str,
    now: datetime,
    *,
    registration: bool = False,
    password_reset: bool = False,
) -> None:
    if registration and password_reset:
        raise ValueError("A limiter flow can only use one prefix.")
    throttled_message = "Too many requests. Try again later." if password_reset else "Too many sign-in attempts. Try again later."
    prefix = "password_reset_" if password_reset else "registration_" if registration else ""
    account_type, source_type = prefix + "account", prefix + "source"
    keys = [(account_type, account_digest), (source_type, source_digest)]
    _lock_keys(db, keys)
    cleanup_login_attempts(db, now)
    rows = db.scalars(
        select(LoginAttempt)
        .where(
            LoginAttempt.key_type.in_([account_type, source_type]),
            LoginAttempt.key_digest.in_([account_digest, source_digest]),
        )
        .with_for_update()
    ).all()
    limits = {account_type: ACCOUNT_FAILURE_LIMIT, source_type: SOURCE_FAILURE_LIMIT}
    for row in rows:
        window_end = row.window_started_at + WINDOW
        if now < window_end and row.failure_count >= limits[row.key_type]:
            retry_after = max(1, math.ceil((window_end - now).total_seconds()))
            raise HTTPException(
                status_code=429,
                detail=throttled_message,
                headers={"Retry-After": str(retry_after)},
            )
        if now < row.next_allowed_at:
            retry_after = max(1, math.ceil((row.next_allowed_at - now).total_seconds()))
            raise HTTPException(
                status_code=429,
                detail=throttled_message,
                headers={"Retry-After": str(retry_after)},
            )


def record_login_failure(
    db: Session,
    account_digest: str,
    source_digest: str,
    now: datetime,
    *,
    registration: bool = False,
    password_reset: bool = False,
) -> None:
    cutoff = now - WINDOW
    if registration and password_reset:
        raise ValueError("A limiter flow can only use one prefix.")
    prefix = "password_reset_" if password_reset else "registration_" if registration else ""
    for key_type, digest, limit in (
        (prefix + "account", account_digest, ACCOUNT_FAILURE_LIMIT),
        (prefix + "source", source_digest, SOURCE_FAILURE_LIMIT),
    ):
        table = LoginAttempt.__table__
        current_count = table.c.failure_count
        current_start = table.c.window_started_at
        reset_window = current_start <= cutoff
        next_count = case((reset_window, 1), else_=current_count + 1)
        start_at = case((reset_window, now), else_=current_start)
        delay_seconds = func.least(
            func.power(2, func.greatest(next_count - 2, 0)),
            30,
        )
        next_allowed = (
            now
            if registration
            else case(
                (next_count >= limit, start_at + WINDOW),
                else_=now + delay_seconds * text("INTERVAL '1 second'"),
            )
        )
        statement = insert(LoginAttempt).values(
            key_type=key_type,
            key_digest=digest,
            window_started_at=now,
            failure_count=1,
            next_allowed_at=(
                now if registration else now + timedelta(seconds=1)
            ),
            expires_at=now + RECORD_RETENTION,
        )
        statement = statement.on_conflict_do_update(
            constraint="uq_login_attempts_key",
            set_={
                "window_started_at": start_at,
                "failure_count": next_count,
                "next_allowed_at": next_allowed,
                "expires_at": case(
                    (reset_window, now + RECORD_RETENTION),
                    else_=table.c.expires_at,
                ),
            },
        )
        db.execute(statement)


def clear_account_failures(db: Session, account_digest: str) -> None:
    db.execute(
        delete(LoginAttempt).where(
            LoginAttempt.key_type == "account",
            LoginAttempt.key_digest == account_digest,
        )
    )


def cleanup_login_attempts(db: Session, now: datetime | None = None) -> int:
    current_time = now or datetime.now(timezone.utc)
    result = db.execute(delete(LoginAttempt).where(LoginAttempt.expires_at <= current_time))
    return result.rowcount or 0
