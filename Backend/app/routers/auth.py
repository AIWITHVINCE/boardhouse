from __future__ import annotations

import re
from datetime import timedelta
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field, field_validator
from pwdlib import exceptions as pwd_exceptions
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security import (
    AuthenticatedOwner,
    AuthenticatedUser,
    clear_session_cookie,
    create_session,
    get_authenticated_owner,
    get_authenticated_user,
    password_hash,
    require_trusted_origin,
    revoke_user_sessions,
    set_session_cookie,
    token_digest,
    new_token,
    utc_now,
)
from app.core.email_delivery import EmailDeliveryError, ensure_password_reset_available, send_password_reset_email
from app.core.rate_limit import (
    account_key,
    check_login_allowed,
    clear_account_failures,
    record_login_failure,
    source_key,
    registration_account_key,
    registration_source_key,
    limiter_key,
)
from app.db.models import (
    BoardlySession,
    Owner,
    OwnerInvitation,
    PasswordResetToken,
    Subscription,
    SubscriptionPlan,
    User,
)
from app.db.session import get_db
from app.db.session import get_session_factory


router = APIRouter(prefix="/api/v1/auth", tags=["authentication"])
dummy_password_hash = password_hash.hash("Boardly invalid-account timing placeholder")
Email = Annotated[str, Field(min_length=3, max_length=320)]
Password = Annotated[str, Field(min_length=12, max_length=128)]


class Credentials(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: Email
    password: Password

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        normalized = value.strip().lower()
        if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", normalized):
            raise ValueError("Enter a valid email address.")
        return normalized


class RegistrationCredentials(Credentials):
    invitation_token: Annotated[
        str, Field(min_length=20, max_length=128, pattern=r"^[A-Za-z0-9_-]+$")
    ]


class RenterRegistrationCredentials(Credentials):
    pass


class PasswordChange(BaseModel):
    current_password: Annotated[str, Field(min_length=1, max_length=128)]
    new_password: Password


class PasswordResetRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: Email

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        normalized = value.strip().lower()
        if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", normalized):
            raise ValueError("Enter a valid email address.")
        return normalized


class PasswordResetConfirmation(BaseModel):
    model_config = ConfigDict(extra="forbid")

    token: Annotated[str, Field(min_length=20, max_length=128, pattern=r"^[A-Za-z0-9_-]+$")]
    new_password: Password


class PasswordResetAccepted(BaseModel):
    message: str = "If an account matches that email, password reset instructions will be sent."


RESET_TOKEN_LIFETIME = timedelta(minutes=30)


def _deliver_reset_email(email: str, raw_token: str, token_id: UUID) -> None:
    try:
        send_password_reset_email(email, raw_token, token_id)
    except EmailDeliveryError:
        with get_session_factory()() as db:
            reset_token = db.scalar(
                select(PasswordResetToken)
                .where(PasswordResetToken.id == token_id)
                .with_for_update()
            )
            if reset_token is not None and reset_token.consumed_at is None:
                reset_token.consumed_at = utc_now()
                db.commit()


class SessionResponse(BaseModel):
    email: str
    csrf_token: str
    platform_role: str
    verification_status: str
    is_verified: bool


def _safe_credential_failure() -> HTTPException:
    return HTTPException(status_code=401, detail="Email or password is incorrect.")


def _session_response(db: Session, user: User, response: Response) -> SessionResponse:
    session_record, raw_session, raw_csrf = create_session(db, user)
    set_session_cookie(response, raw_session)
    owner = db.scalar(select(Owner).where(Owner.user_id == user.id))
    return SessionResponse(
        email=user.email,
        csrf_token=raw_csrf,
        platform_role=user.platform_role,
        verification_status=owner.verification_status if owner else ("renter" if user.platform_role == "renter" else "staff"),
        is_verified=owner is not None and owner.verification_status == "verified",
    )


@router.post("/register", status_code=201, response_model=SessionResponse)
def register(
    credentials: RegistrationCredentials,
    response: Response,
    request: Request,
    db: Session = Depends(get_db),
) -> SessionResponse:
    request.state.event_category = "registration"
    require_trusted_origin(request)
    account_digest = registration_account_key(credentials.email)
    source = request.client.host if request.client is not None else "unknown"
    source_digest = registration_source_key(source)
    now = utc_now()
    try:
        check_login_allowed(db, account_digest, source_digest, now, registration=True)
        # Count every syntactically valid attempt, successful or not, independently
        # from the login limiter. The counter commits before invitation redemption.
        record_login_failure(
            db, account_digest, source_digest, now, registration=True
        )
        db.commit()
    except HTTPException:
        db.rollback()
        raise

    invitation = db.scalar(
        select(OwnerInvitation)
        .where(OwnerInvitation.token_hash == token_digest(credentials.invitation_token))
        .with_for_update()
    )
    if (
        invitation is None
        or invitation.email != credentials.email
        or invitation.expires_at <= now
        or invitation.revoked_at is not None
        or invitation.consumed_at is not None
    ):
        db.rollback()
        request.state.outcome = "failure"
        raise HTTPException(status_code=400, detail="Invitation is invalid or unavailable.")

    user = User(email=credentials.email, password_hash=password_hash.hash(credentials.password))
    db.add(user)
    try:
        db.flush()
        owner = Owner(user_id=user.id)
        db.add(owner)
        db.flush()
        free_plan = db.scalar(
            select(SubscriptionPlan).where(
                SubscriptionPlan.code == "free",
                SubscriptionPlan.is_active.is_(True),
            )
        )
        if free_plan is None:
            db.rollback()
            raise HTTPException(status_code=503, detail="Owner plans are unavailable.")
        db.add(Subscription(owner_id=owner.id, plan_id=free_plan.id, status="active"))
        invitation.consumed_at = now
        invitation.consumed_by_user_id = user.id
        result = _session_response(db, user, response)
        db.commit()
    except IntegrityError:
        db.rollback()
        request.state.outcome = "failure"
        raise HTTPException(
            status_code=409,
            detail="Unable to create an account with these details. Try logging in.",
        ) from None
    request.state.outcome = "success"
    return result


@router.post("/renter/register", status_code=201, response_model=SessionResponse)
def register_renter(
    credentials: RenterRegistrationCredentials,
    response: Response,
    request: Request,
    db: Session = Depends(get_db),
) -> SessionResponse:
    request.state.event_category = "renter_registration"
    require_trusted_origin(request)
    account_digest = registration_account_key(credentials.email)
    source = request.client.host if request.client is not None else "unknown"
    source_digest = registration_source_key(source)
    now = utc_now()
    try:
        check_login_allowed(db, account_digest, source_digest, now, registration=True)
        record_login_failure(db, account_digest, source_digest, now, registration=True)
        db.commit()
    except HTTPException:
        db.rollback()
        raise

    user = User(
        email=credentials.email,
        password_hash=password_hash.hash(credentials.password),
        platform_role="renter",
    )
    db.add(user)
    try:
        db.flush()
        result = _session_response(db, user, response)
        db.commit()
    except IntegrityError:
        db.rollback()
        request.state.outcome = "failure"
        raise HTTPException(
            status_code=409,
            detail="Unable to create an account with these details. Try logging in.",
        ) from None
    request.state.outcome = "success"
    return result


@router.post("/login", response_model=SessionResponse)
def login(
    credentials: Credentials,
    response: Response,
    request: Request,
    db: Session = Depends(get_db),
) -> SessionResponse:
    request.state.event_category = "login"
    require_trusted_origin(request)
    account_digest = account_key(credentials.email)
    source = request.client.host if request.client is not None else "unknown"
    source_digest = source_key(source)
    now = utc_now()
    check_login_allowed(db, account_digest, source_digest, now)
    user = db.scalar(select(User).where(User.email == credentials.email))
    stored_hash = user.password_hash if user is not None else dummy_password_hash
    try:
        valid = password_hash.verify(credentials.password, stored_hash)
    except (pwd_exceptions.UnknownHashError, ValueError):
        valid = False
    if user is None or user.account_state != "active":
        valid = False
    if not valid:
        record_login_failure(db, account_digest, source_digest, now)
        db.commit()
        request.state.outcome = "failure"
        raise _safe_credential_failure()

    # A new authentication boundary always replaces any prior browser session.
    from app.core.settings import get_settings

    raw_existing = request.cookies.get(get_settings().session_cookie_name)
    if raw_existing:
        old_session = db.scalar(
            select(BoardlySession).where(BoardlySession.token_hash == token_digest(raw_existing))
        )
        if old_session is not None and old_session.revoked_at is None:
            old_session.revoked_at = utc_now()
    result = _session_response(db, user, response)
    clear_account_failures(db, account_digest)
    db.commit()
    request.state.outcome = "success"
    return result


@router.get("/session", response_model=SessionResponse)
def current_session(
    request: Request,
    authenticated: AuthenticatedUser = Depends(get_authenticated_user),
    db: Session = Depends(get_db),
) -> SessionResponse:
    request.state.event_category = "session"
    request.state.outcome = "success"
    # Rotate the CSRF secret on bootstrap; only its digest remains in the database.
    import secrets

    raw_csrf = secrets.token_urlsafe(32)
    authenticated.session.csrf_token_hash = token_digest(raw_csrf)
    db.commit()
    owner = db.scalar(select(Owner).where(Owner.user_id == authenticated.user.id))
    return SessionResponse(
        email=authenticated.user.email,
        csrf_token=raw_csrf,
        platform_role=authenticated.user.platform_role,
        verification_status=owner.verification_status if owner else ("renter" if authenticated.user.platform_role == "renter" else "staff"),
        is_verified=owner is not None and owner.verification_status == "verified",
    )


@router.get("/csrf")
def refresh_csrf(
    request: Request,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    request.state.event_category = "csrf_refresh"
    request.state.outcome = "success"
    import secrets

    raw_csrf = secrets.token_urlsafe(32)
    authenticated.session.csrf_token_hash = token_digest(raw_csrf)
    db.commit()
    return {"csrf_token": raw_csrf}


@router.post("/logout", status_code=204)
def logout(
    request: Request,
    response: Response,
    authenticated: AuthenticatedUser = Depends(get_authenticated_user),
    db: Session = Depends(get_db),
) -> Response:
    request.state.event_category = "logout"
    request.state.outcome = "success"
    authenticated.session.revoked_at = utc_now()
    db.commit()
    clear_session_cookie(response)
    response.status_code = 204
    return response


@router.post("/password", status_code=204)
def change_password(
    payload: PasswordChange,
    response: Response,
    request: Request,
    authenticated: AuthenticatedUser = Depends(get_authenticated_user),
    db: Session = Depends(get_db),
) -> Response:
    request.state.event_category = "password_change"
    try:
        valid = password_hash.verify(payload.current_password, authenticated.user.password_hash)
    except (pwd_exceptions.UnknownHashError, ValueError):
        valid = False
    if not valid:
        request.state.outcome = "failure"
        raise _safe_credential_failure()
    now = utc_now()
    user = db.scalar(select(User).where(User.id == authenticated.user.id).with_for_update())
    if user is None or user.account_state != "active":
        request.state.outcome = "failure"
        raise HTTPException(status_code=401, detail="Authentication required.")
    user.password_hash = password_hash.hash(payload.new_password)
    for token in db.scalars(select(PasswordResetToken).where(
        PasswordResetToken.user_id == user.id,
        PasswordResetToken.consumed_at.is_(None),
    ).with_for_update()):
        token.consumed_at = now
    revoke_user_sessions(db, user.id)
    db.commit()
    clear_session_cookie(response)
    response.status_code = 204
    request.state.outcome = "success"
    return response


@router.post("/password/reset/request", response_model=PasswordResetAccepted, status_code=202)
def request_password_reset(
    payload: PasswordResetRequest,
    request: Request,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
) -> PasswordResetAccepted:
    request.state.event_category = "password_recovery"
    require_trusted_origin(request)
    # Check configuration before looking up the address so an unset provider
    # cannot create an account-existence side channel.
    ensure_password_reset_available()
    now = utc_now()
    source = request.client.host if request.client is not None else "unknown"
    account_digest = limiter_key("password_reset_account", payload.email)
    source_digest = limiter_key("password_reset_source", source)
    try:
        check_login_allowed(db, account_digest, source_digest, now, password_reset=True)
        record_login_failure(db, account_digest, source_digest, now, password_reset=True)
        db.commit()
    except HTTPException:
        db.rollback()
        raise

    user = db.scalar(select(User).where(User.email == payload.email))
    if user is not None and user.account_state == "active":
        token_now = utc_now()
        for previous in db.scalars(select(PasswordResetToken).where(
            PasswordResetToken.user_id == user.id,
            PasswordResetToken.consumed_at.is_(None),
        ).with_for_update()):
            previous.consumed_at = token_now
        raw_token = new_token()
        reset_token = PasswordResetToken(
            user_id=user.id,
            token_hash=token_digest(raw_token),
            created_at=token_now,
            expires_at=token_now + RESET_TOKEN_LIFETIME,
        )
        db.add(reset_token)
        db.flush()
        token_id = reset_token.id
        db.commit()
        background_tasks.add_task(_deliver_reset_email, user.email, raw_token, token_id)
    request.state.outcome = "success"
    return PasswordResetAccepted()


@router.post("/password/reset/confirm", status_code=204)
def confirm_password_reset(
    payload: PasswordResetConfirmation,
    response: Response,
    request: Request,
    db: Session = Depends(get_db),
) -> Response:
    request.state.event_category = "password_recovery"
    require_trusted_origin(request)
    now = utc_now()
    candidate = db.scalar(
        select(PasswordResetToken)
        .where(PasswordResetToken.token_hash == token_digest(payload.token))
    )
    if candidate is None:
        request.state.outcome = "failure"
        raise HTTPException(status_code=400, detail="This password reset link is invalid or expired.")
    user = db.scalar(select(User).where(User.id == candidate.user_id).with_for_update())
    if user is None or user.account_state != "active":
        request.state.outcome = "failure"
        raise HTTPException(status_code=400, detail="This password reset link is invalid or expired.")
    reset_token = db.scalar(
        select(PasswordResetToken)
        .where(PasswordResetToken.id == candidate.id)
        .with_for_update()
    )
    if reset_token is None or reset_token.consumed_at is not None or reset_token.expires_at <= now:
        request.state.outcome = "failure"
        raise HTTPException(status_code=400, detail="This password reset link is invalid or expired.")

    user.password_hash = password_hash.hash(payload.new_password)
    reset_token.consumed_at = now
    for other in db.scalars(select(PasswordResetToken).where(
        PasswordResetToken.user_id == user.id,
        PasswordResetToken.id != reset_token.id,
        PasswordResetToken.consumed_at.is_(None),
    ).with_for_update()):
        other.consumed_at = now
    revoke_user_sessions(db, user.id, now)
    db.commit()
    clear_session_cookie(response)
    response.status_code = 204
    request.state.outcome = "success"
    return response
