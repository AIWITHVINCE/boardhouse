from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from uuid import uuid4

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
import pytest

from app.core.security import token_digest, utc_now
from app.db.models import BoardlySession, Owner, OwnerInvitation, User
from app.maintenance import issue_owner_invitation

ORIGIN = {"Origin": "http://localhost:5173"}
PASSWORD = "Correct horse battery staple 2026!"


def _redeem(client, token: str, email: str):
    return client.post(
        "/api/v1/auth/register",
        headers=ORIGIN,
        json={"email": email, "password": PASSWORD, "invitation_token": token},
    )


def test_invitation_is_single_use_email_bound_and_only_hash_is_stored(client, database_session):
    email = f"{uuid4()}@example.test"
    raw_token = issue_owner_invitation(f" {email.upper()} ")
    invitation = database_session.scalar(
        select(OwnerInvitation).where(OwnerInvitation.token_hash == token_digest(raw_token))
    )
    assert invitation is not None
    assert invitation.email == email
    assert invitation.token_hash != raw_token
    assert len(invitation.token_hash) == 64
    assert invitation.expires_at - invitation.created_at == timedelta(hours=24)

    created = _redeem(client, raw_token, email.upper())
    assert created.status_code == 201
    assert database_session.scalar(select(User).where(User.email == email)) is not None
    database_session.refresh(invitation)
    invitation = database_session.get(OwnerInvitation, invitation.id)
    assert invitation is not None and invitation.consumed_at is not None
    assert invitation.consumed_by_user_id is not None

    replay = _redeem(client, raw_token, email)
    assert replay.status_code == 400
    assert replay.json() == {"detail": "Invitation is invalid or unavailable."}


def test_invalid_expired_revoked_and_mismatched_invitations_create_nothing(client, database_session):
    cases = []
    for state in ("expired", "revoked", "mismatch", "unknown"):
        email = f"{uuid4()}@example.test"
        token = issue_owner_invitation(email)
        invite = database_session.scalar(
            select(OwnerInvitation).where(OwnerInvitation.token_hash == token_digest(token))
        )
        assert invite is not None
        if state == "expired":
            invite.created_at = utc_now() - timedelta(days=2)
            invite.expires_at = utc_now() - timedelta(seconds=1)
        elif state == "revoked":
            invite.revoked_at = utc_now()
        database_session.commit()
        cases.append((state, token, email))

    for state, token, email in cases:
        attempted_email = f"{uuid4()}@example.test" if state == "mismatch" else email
        if state == "unknown":
            token = "A" * 43
        response = _redeem(client, token, attempted_email)
        assert response.status_code == 400
        assert response.json() == {"detail": "Invitation is invalid or unavailable."}
        assert database_session.scalar(select(User).where(User.email == email)) is None
        assert database_session.scalar(
            select(BoardlySession).where(BoardlySession.user_id.in_(select(User.id).where(User.email == email)))
        ) is None


def test_registration_requires_invitation_and_rejects_malformed_token(client):
    response = client.post(
        "/api/v1/auth/register",
        headers=ORIGIN,
        json={"email": f"{uuid4()}@example.test", "password": PASSWORD},
    )
    assert response.status_code == 422
    malformed = _redeem(client, "not a token", f"{uuid4()}@example.test")
    assert malformed.status_code == 422


def test_concurrent_redemption_consumes_invitation_once(client, database_session, monkeypatch):
    import app.routers.auth as auth_router

    # Isolate the row-lock race from intentional progressive rate-limit delays.
    monkeypatch.setattr(auth_router, "check_login_allowed", lambda *args, **kwargs: None)
    monkeypatch.setattr(auth_router, "record_login_failure", lambda *args, **kwargs: None)
    email = f"{uuid4()}@example.test"
    token = issue_owner_invitation(email)

    def attempt(_):
        from fastapi.testclient import TestClient
        from app.main import app

        with TestClient(app, base_url="http://testserver") as parallel_client:
            return _redeem(parallel_client, token, email).status_code

    with ThreadPoolExecutor(max_workers=2) as executor:
        statuses = list(executor.map(attempt, range(2)))
    assert sorted(statuses) == [201, 400]
    user = database_session.scalar(select(User).where(User.email == email))
    assert user is not None
    assert len(database_session.scalars(select(Owner).where(Owner.user_id == user.id)).all()) == 1
    assert len(database_session.scalars(select(BoardlySession).where(BoardlySession.user_id == user.id)).all()) == 1


def test_session_creation_failure_rolls_back_account_and_invitation(client, database_session, monkeypatch):
    import app.routers.auth as auth_router

    email = f"{uuid4()}@example.test"
    token = issue_owner_invitation(email)

    def fail_session_creation(*args, **kwargs):
        raise IntegrityError("session insert", {}, RuntimeError("test failure"))

    monkeypatch.setattr(auth_router, "create_session", fail_session_creation)
    response = _redeem(client, token, email)
    assert response.status_code == 409
    assert "set-cookie" not in response.headers
    assert database_session.scalar(select(User).where(User.email == email)) is None
    assert database_session.scalar(
        select(OwnerInvitation).where(OwnerInvitation.token_hash == token_digest(token), OwnerInvitation.consumed_at.is_not(None))
    ) is None
    assert database_session.scalar(
        select(BoardlySession).where(BoardlySession.user_id.in_(select(User.id).where(User.email == email)))
    ) is None


def test_concurrent_distinct_invitations_cannot_create_duplicate_accounts(client, database_session, monkeypatch):
    import app.routers.auth as auth_router

    monkeypatch.setattr(auth_router, "check_login_allowed", lambda *args, **kwargs: None)
    monkeypatch.setattr(auth_router, "record_login_failure", lambda *args, **kwargs: None)
    email = f"{uuid4()}@example.test"
    tokens = [issue_owner_invitation(email), issue_owner_invitation(email)]

    def attempt(token):
        from fastapi.testclient import TestClient
        from app.main import app

        with TestClient(app, base_url="http://testserver") as parallel_client:
            return _redeem(parallel_client, token, email).status_code

    with ThreadPoolExecutor(max_workers=2) as executor:
        statuses = list(executor.map(attempt, tokens))
    assert sorted(statuses) == [201, 409]
    assert len(database_session.scalars(select(User).where(User.email == email)).all()) == 1
    assert len(database_session.scalars(select(OwnerInvitation).where(
        OwnerInvitation.email == email,
        OwnerInvitation.consumed_at.is_not(None),
    )).all()) == 1


def test_invitation_creation_is_not_exposed_over_http(client):
    response = client.post(
        "/api/v1/auth/invitations",
        headers=ORIGIN,
        json={"email": "pilot@example.test"},
    )
    assert response.status_code == 404


def test_registration_secret_values_are_not_emitted_to_logs(client, caplog):
    email = f"{uuid4()}@example.test"
    token = issue_owner_invitation(email)
    response = _redeem(client, token, email)
    assert response.status_code == 201
    assert token not in response.text
    assert PASSWORD not in response.text
    assert token not in caplog.text
    assert PASSWORD not in caplog.text


def test_registration_rate_limits_use_separate_account_and_source_counters(database_session):
    from fastapi import HTTPException
    from app.core.rate_limit import (
        check_login_allowed,
        record_login_failure,
        registration_account_key,
        registration_source_key,
        account_key,
        source_key,
    )
    from app.db.models import LoginAttempt

    now = utc_now()
    account_email = f"{uuid4()}@example.test"
    account_digest = registration_account_key(account_email)
    source_digest = registration_source_key(f"registration-{uuid4()}")
    for attempt in range(5):
        check_login_allowed(database_session, account_digest, source_digest, now + timedelta(seconds=attempt * 2), registration=True)
        record_login_failure(database_session, account_digest, source_digest, now + timedelta(seconds=attempt * 2), registration=True)
        database_session.commit()
    try:
        check_login_allowed(database_session, account_digest, source_digest, now + timedelta(seconds=12), registration=True)
    except HTTPException as error:
        assert error.status_code == 429
    else:
        raise AssertionError("registration account limit was not enforced")
    database_session.rollback()

    row = database_session.scalar(
        select(LoginAttempt).where(LoginAttempt.key_digest == account_digest)
    )
    assert row is not None and row.key_type == "registration_account"
    assert database_session.scalar(
        select(LoginAttempt).where(LoginAttempt.key_digest == account_key(account_email))
    ) is None
    assert database_session.scalar(
        select(LoginAttempt).where(LoginAttempt.key_digest == source_key("registration-source-test"))
    ) is None


def test_registration_first_attempt_does_not_add_source_cooldown(database_session):
    from app.core.rate_limit import (
        check_login_allowed,
        record_login_failure,
        registration_account_key,
        registration_source_key,
    )

    now = utc_now()
    account_digest = registration_account_key(f"{uuid4()}@example.test")
    source_digest = registration_source_key(f"source-{uuid4()}")
    check_login_allowed(database_session, account_digest, source_digest, now, registration=True)
    record_login_failure(database_session, account_digest, source_digest, now, registration=True)
    database_session.commit()

    check_login_allowed(database_session, account_digest, source_digest, now, registration=True)


def test_registration_source_counter_allows_thirty_then_blocks(database_session):
    from fastapi import HTTPException
    from app.core.rate_limit import (
        check_login_allowed,
        record_login_failure,
        registration_account_key,
        registration_source_key,
    )

    now = utc_now()
    source_digest = registration_source_key(f"source-{uuid4()}")
    for attempt in range(30):
        account_digest = registration_account_key(f"{uuid4()}@example.test")
        check_login_allowed(database_session, account_digest, source_digest, now, registration=True)
        record_login_failure(database_session, account_digest, source_digest, now, registration=True)
        database_session.commit()
    with pytest.raises(HTTPException) as blocked:
        check_login_allowed(
            database_session,
            registration_account_key(f"{uuid4()}@example.test"),
            source_digest,
            now + timedelta(minutes=14),
            registration=True,
        )
    assert blocked.value.status_code == 429
    database_session.rollback()
