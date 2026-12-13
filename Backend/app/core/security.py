from __future__ import annotations

import hashlib
import secrets
from datetime import datetime, timedelta, timezone
from uuid import UUID

from fastapi import Depends, HTTPException, Request, Response
from pwdlib import PasswordHash
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.settings import get_settings
from app.db.models import BoardlySession, Owner, User
from app.db.session import get_db


password_hash = PasswordHash.recommended()
IDLE_TIMEOUT = timedelta(days=7)
MAX_SESSION_LIFETIME = timedelta(days=30)
COOKIE_MAX_AGE = int(MAX_SESSION_LIFETIME.total_seconds())
UNSAFE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}


def token_digest(token: str) -> str:
    return hashlib.sha256(token.encode("ascii")).hexdigest()


def new_token() -> str:
    return secrets.token_urlsafe(32)


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def require_trusted_origin(request: Request) -> None:
    origin = request.headers.get("origin")
    if not origin or origin.rstrip("/") not in get_settings().allowed_origins:
        raise HTTPException(status_code=403, detail="Request origin is not allowed.")


def set_session_cookie(response: Response, raw_token: str) -> None:
    settings = get_settings()
    response.set_cookie(
        key=settings.session_cookie_name,
        value=raw_token,
        max_age=COOKIE_MAX_AGE,
        path="/",
        secure=settings.cookie_secure,
        httponly=True,
        samesite="lax",
    )


def clear_session_cookie(response: Response) -> None:
    settings = get_settings()
    response.delete_cookie(
        key=settings.session_cookie_name,
        path="/",
        secure=settings.cookie_secure,
        httponly=True,
        samesite="lax",
    )


def create_session(db: Session, user: User) -> tuple[BoardlySession, str, str]:
    now = utc_now()
    raw_session_token = new_token()
    raw_csrf_token = new_token()
    absolute_expiry = now + MAX_SESSION_LIFETIME
    session_record = BoardlySession(
        user_id=user.id,
        token_hash=token_digest(raw_session_token),
        csrf_token_hash=token_digest(raw_csrf_token),
        created_at=now,
        last_activity_at=now,
        idle_expires_at=min(now + IDLE_TIMEOUT, absolute_expiry),
        absolute_expires_at=absolute_expiry,
    )
    db.add(session_record)
    db.flush()
    return session_record, raw_session_token, raw_csrf_token


def revoke_user_sessions(db: Session, user_id: UUID, now: datetime | None = None) -> None:
    revoked_at = now or utc_now()
    records = db.scalars(
        select(BoardlySession).where(
            BoardlySession.user_id == user_id,
            BoardlySession.revoked_at.is_(None),
        )
    )
    for record in records:
        record.revoked_at = revoked_at


def deactivate_user(db: Session, user: User, now: datetime | None = None) -> None:
    user.account_state = "disabled"
    revoke_user_sessions(db, user.id, now)


class AuthenticatedOwner:
    def __init__(self, user: User, owner: Owner, session: BoardlySession):
        self.user = user
        self.owner = owner
        self.session = session


class AuthenticatedRenter:
    def __init__(self, user: User, session: BoardlySession):
        self.user = user
        self.session = session


class AuthenticatedUser:
    def __init__(self, user: User, session: BoardlySession):
        self.user = user
        self.session = session


def get_authenticated_user(
    request: Request,
    db: Session = Depends(get_db),
) -> AuthenticatedUser:
    settings = get_settings()
    raw_token = request.cookies.get(settings.session_cookie_name)
    if not raw_token or len(raw_token) > 128:
        raise HTTPException(status_code=401, detail="Authentication required.")

    now = utc_now()
    session_record = db.scalar(
        select(BoardlySession)
        .where(BoardlySession.token_hash == token_digest(raw_token))
        .with_for_update()
    )
    if (
        session_record is None
        or session_record.revoked_at is not None
        or session_record.idle_expires_at <= now
        or session_record.absolute_expires_at <= now
    ):
        raise HTTPException(status_code=401, detail="Authentication required.")

    user = db.get(User, session_record.user_id)
    if user is None or user.account_state != "active":
        raise HTTPException(status_code=401, detail="Authentication required.")
    if request.method.upper() in UNSAFE_METHODS:
        require_trusted_origin(request)
        supplied_csrf = request.headers.get("x-csrf-token", "")
        if (
            not supplied_csrf
            or session_record.csrf_token_hash is None
            or not secrets.compare_digest(
                token_digest(supplied_csrf), session_record.csrf_token_hash
            )
        ):
            raise HTTPException(status_code=403, detail="CSRF validation failed.")

    session_record.last_activity_at = now
    session_record.idle_expires_at = min(now + IDLE_TIMEOUT, session_record.absolute_expires_at)
    # Protected read-only routes have no later write/commit of their own. Persist
    # the sliding expiry here so closing their request-scoped DB session cannot
    # roll this security-critical activity update back.
    db.commit()
    return AuthenticatedUser(user, session_record)


def get_authenticated_owner(
    authenticated: AuthenticatedUser = Depends(get_authenticated_user),
    db: Session = Depends(get_db),
) -> AuthenticatedOwner:
    if authenticated.user.platform_role != "owner":
        raise HTTPException(status_code=403, detail="Owner access is unavailable.")
    owner = db.scalar(select(Owner).where(Owner.user_id == authenticated.user.id))
    if owner is None:
        raise HTTPException(status_code=403, detail="Owner access is unavailable.")
    return AuthenticatedOwner(authenticated.user, owner, authenticated.session)


def get_authenticated_renter(
    authenticated: AuthenticatedUser = Depends(get_authenticated_user),
) -> AuthenticatedRenter:
    if authenticated.user.platform_role != "renter":
        raise HTTPException(status_code=403, detail="Renter access is unavailable.")
    return AuthenticatedRenter(authenticated.user, authenticated.session)


def get_authenticated_reviewer(
    authenticated: AuthenticatedUser = Depends(get_authenticated_user),
) -> AuthenticatedUser:
    if authenticated.user.platform_role not in {
        "verification_reviewer",
        "verification_admin",
    }:
        raise HTTPException(status_code=403, detail="Verification staff access is required.")
    return authenticated


def get_authenticated_privacy_reviewer(
    authenticated: AuthenticatedUser = Depends(get_authenticated_user),
) -> AuthenticatedUser:
    if authenticated.user.platform_role != "privacy_reviewer":
        raise HTTPException(status_code=403, detail="Privacy review access is required.")
    return authenticated


def require_verified_owner(
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
) -> AuthenticatedOwner:
    """Require verification for public owner or renter-facing operations."""
    if authenticated.owner.verification_status != "verified":
        raise HTTPException(
            status_code=403,
            detail="Owner verification is required for this action.",
        )
    return authenticated
