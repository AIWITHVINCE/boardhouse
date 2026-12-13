from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from http.cookies import SimpleCookie
from io import BytesIO
import json
from uuid import uuid4

import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session


ORIGIN = {"Origin": "http://localhost:5173"}
COOKIE_NAME = "boardly_session_dev"
PASSWORD = "Correct horse battery staple 2026!"


def image_upload():
    from PIL import Image

    image = BytesIO()
    Image.new("RGB", (8, 8), color=(44, 117, 165)).save(image, format="JPEG")
    return ("synthetic.jpg", image.getvalue(), "image/jpeg")


def register(client, email: str) -> tuple[str, str]:
    from app.maintenance import issue_owner_invitation

    invitation_token = issue_owner_invitation(email)
    response = client.post(
        "/api/v1/auth/register",
        headers=ORIGIN,
        json={"email": email, "password": PASSWORD, "invitation_token": invitation_token},
    )
    assert response.status_code == 201, response.text
    assert response.headers["set-cookie"].lower().find("httponly") >= 0
    assert response.headers["set-cookie"].lower().find("samesite=lax") >= 0
    parsed_cookie = SimpleCookie()
    parsed_cookie.load(response.headers["set-cookie"])
    return response.json()["csrf_token"], parsed_cookie[COOKIE_NAME].value


def create_property(client, name: str, csrf_token: str, **extra):
    payload = {
        "name": name,
        "address_line1": "1 Test Street",
        "barangay": "Test",
        "city": "Test City",
        "province": "Test Province",
        "postal_code": "8000",
        **extra,
    }
    return client.post(
        "/api/v1/properties",
        headers={**ORIGIN, "X-CSRF-Token": csrf_token},
        data={"payload": json.dumps(payload)},
        files={"image": image_upload()},
    )


def create_room(client, property_id: str, csrf_token: str, **extra):
    payload = {
        "name": "Synthetic test room",
        "room_number": str(uuid4())[:8],
        "bed_count": 1,
        "room_style": "standard",
        "bathroom_access": "shared",
        "rent_amount": "6500.00",
        "status": "available",
        **extra,
    }
    return client.post(
        f"/api/v1/properties/{property_id}/rooms",
        headers={**ORIGIN, "X-CSRF-Token": csrf_token},
        data={"payload": json.dumps(payload)},
        files={"image": image_upload()},
    )


def test_registration_creates_owner_hashes_password_and_issues_session(client, database_session):
    email = f"{uuid4()}@example.test"
    csrf_token, raw_cookie = register(client, email)
    response = client.get("/api/v1/auth/session")

    from app.db.models import Owner, User

    user = database_session.scalar(select(User).where(User.email == email))
    assert user is not None
    assert user.password_hash != PASSWORD
    assert user.password_hash.startswith("$argon2id$")
    assert database_session.scalar(select(Owner).where(Owner.user_id == user.id)) is not None
    assert raw_cookie
    assert len(csrf_token) >= 40
    assert response.json()["verification_status"] == "unverified"
    assert response.json()["is_verified"] is False
    assert response.json()["platform_role"] == "owner"


def test_registration_rejects_short_password_and_extra_owner_fields(client):
    short = client.post(
        "/api/v1/auth/register",
        headers=ORIGIN,
        json={"email": f"{uuid4()}@example.test", "password": "short"},
    )
    assert short.status_code == 422

    extra = client.post(
        "/api/v1/auth/register",
        headers=ORIGIN,
        json={
            "email": f"{uuid4()}@example.test",
            "password": PASSWORD,
            "invitation_token": "x" * 32,
            "owner_id": "attacker-selected-owner",
        },
    )
    assert extra.status_code == 422


def test_login_success_and_invalid_credentials_are_generic(client, database_session):
    email = f"{uuid4()}@example.test"
    register(client, email)

    invalid = client.post(
        "/api/v1/auth/login",
        headers=ORIGIN,
        json={"email": email, "password": "Definitely wrong password!"},
    )
    assert invalid.status_code == 401
    assert invalid.json()["detail"] == "Email or password is incorrect."

    # The first failed attempt has a progressive one-second delay.
    import time

    time.sleep(1.05)
    valid = client.post(
        "/api/v1/auth/login",
        headers=ORIGIN,
        json={"email": email, "password": PASSWORD},
    )
    assert valid.status_code == 200
    assert valid.json()["email"] == email
    assert valid.json()["csrf_token"]
    assert valid.json()["verification_status"] == "unverified"
    assert valid.json()["is_verified"] is False

    from app.core.rate_limit import account_key, source_key
    from app.db.models import LoginAttempt

    account_failures = database_session.scalar(
        select(LoginAttempt).where(
            LoginAttempt.key_type == "account",
            LoginAttempt.key_digest == account_key(email),
        )
    )
    source_failures = database_session.scalar(
        select(LoginAttempt).where(
            LoginAttempt.key_type == "source",
            LoginAttempt.key_digest == source_key("testclient"),
        )
    )
    assert account_failures is None
    assert source_failures is not None


def test_expired_and_revoked_sessions_are_rejected(client, database_session):
    from app.core.security import token_digest, utc_now
    from app.db.models import BoardlySession, Owner, User

    now = utc_now()
    user = User(email=f"{uuid4()}@example.test", password_hash="test-hash")
    database_session.add(user)
    database_session.flush()
    database_session.add(Owner(user_id=user.id))
    expired_raw = f"expired-{uuid4()}"
    database_session.add(
        BoardlySession(
            user_id=user.id,
            token_hash=token_digest(expired_raw),
            csrf_token_hash="0" * 64,
            created_at=now - timedelta(days=8),
            last_activity_at=now - timedelta(days=8),
            idle_expires_at=now - timedelta(days=1),
            absolute_expires_at=now + timedelta(days=20),
        )
    )
    revoked_raw = f"revoked-{uuid4()}"
    database_session.add(
        BoardlySession(
            user_id=user.id,
            token_hash=token_digest(revoked_raw),
            csrf_token_hash="0" * 64,
            created_at=now - timedelta(minutes=1),
            last_activity_at=now - timedelta(minutes=1),
            idle_expires_at=now + timedelta(days=7) - timedelta(minutes=1),
            absolute_expires_at=now + timedelta(days=29),
            revoked_at=now,
        )
    )
    absolute_expired_raw = f"absolute-expired-{uuid4()}"
    database_session.add(
        BoardlySession(
            user_id=user.id,
            token_hash=token_digest(absolute_expired_raw),
            csrf_token_hash="0" * 64,
            created_at=now - timedelta(days=31),
            last_activity_at=now - timedelta(days=2),
            idle_expires_at=now - timedelta(days=1),
            absolute_expires_at=now - timedelta(days=1),
        )
    )
    database_session.commit()

    for token in (expired_raw, revoked_raw, absolute_expired_raw):
        client.cookies.clear()
        client.cookies.set(COOKIE_NAME, token)
        response = client.get("/api/v1/properties")
        assert response.status_code == 401


def test_protected_get_persists_sliding_idle_expiry(client, database_session):
    from app.core.security import token_digest, utc_now
    from app.db.models import BoardlySession
    from app.db.session import get_session_factory

    _, raw_cookie = register(client, f"{uuid4()}@example.test")
    token_hash = token_digest(raw_cookie)
    now = utc_now()
    session_record = database_session.scalar(
        select(BoardlySession).where(BoardlySession.token_hash == token_hash)
    )
    assert session_record is not None
    session_record.created_at = now - timedelta(days=1)
    session_record.last_activity_at = now - timedelta(days=1)
    session_record.idle_expires_at = now + timedelta(days=6)
    session_record.absolute_expires_at = now + timedelta(days=29)
    database_session.commit()
    previous_activity = session_record.last_activity_at

    response = client.get("/api/v1/properties")
    assert response.status_code == 200

    # Reload in a separate DB session so the assertion proves commit-to-database.
    with get_session_factory()() as reloaded_db:
        persisted = reloaded_db.scalar(
            select(BoardlySession).where(BoardlySession.token_hash == token_hash)
        )
        assert persisted is not None
        assert persisted.last_activity_at > previous_activity
        assert persisted.idle_expires_at == persisted.last_activity_at + timedelta(days=7)
        assert persisted.idle_expires_at <= persisted.absolute_expires_at


def test_protected_get_never_extends_session_past_absolute_lifetime(client, database_session):
    from app.core.security import token_digest, utc_now
    from app.db.models import BoardlySession
    from app.db.session import get_session_factory

    _, raw_cookie = register(client, f"{uuid4()}@example.test")
    token_hash = token_digest(raw_cookie)
    now = utc_now()
    session_record = database_session.scalar(
        select(BoardlySession).where(BoardlySession.token_hash == token_hash)
    )
    assert session_record is not None
    session_record.created_at = now - timedelta(days=27)
    session_record.last_activity_at = now - timedelta(days=1)
    session_record.idle_expires_at = now + timedelta(days=2)
    session_record.absolute_expires_at = now + timedelta(days=3)
    database_session.commit()

    response = client.get("/api/v1/properties")
    assert response.status_code == 200

    with get_session_factory()() as reloaded_db:
        persisted = reloaded_db.scalar(
            select(BoardlySession).where(BoardlySession.token_hash == token_hash)
        )
        assert persisted is not None
        assert persisted.idle_expires_at == persisted.absolute_expires_at


def test_csrf_rejects_missing_or_invalid_token_and_accepts_valid_token(client):
    email = f"{uuid4()}@example.test"
    csrf_token, _ = register(client, email)

    missing = create_property(client, "Missing CSRF", "")
    assert missing.status_code == 403
    invalid = create_property(client, "Invalid CSRF", "incorrect")
    assert invalid.status_code == 403
    accepted = create_property(client, "CSRF protected", csrf_token)
    assert accepted.status_code == 201


def test_spoofed_owner_header_does_not_authenticate_or_change_owner(client):
    unauthenticated = client.get("/api/v1/properties", headers={"X-Owner-Id": "demo-owner"})
    assert unauthenticated.status_code == 401

    csrf_token, _ = register(client, f"{uuid4()}@example.test")
    response = create_property(
        client,
        "Session owner property",
        csrf_token,
        owner_id="another-owner-id",
    )
    assert response.status_code == 422
    created = create_property(client, "Session owner property", csrf_token)
    assert created.status_code == 201
    assert "owner_id" not in created.json()


def test_cross_owner_reads_lists_and_room_writes_are_isolated(client):
    csrf_a, cookie_a = register(client, f"{uuid4()}@example.test")
    prop_a = create_property(client, "Owner A property", csrf_a)
    assert prop_a.status_code == 201

    client.cookies.clear()
    csrf_b, cookie_b = register(client, f"{uuid4()}@example.test")
    prop_b = create_property(client, "Owner B property", csrf_b)
    assert prop_b.status_code == 201

    client.cookies.clear()
    client.cookies.set(COOKIE_NAME, cookie_a)
    owner_a_list = client.get("/api/v1/properties", headers={"X-Owner-Id": "owner-b"})
    assert [item["name"] for item in owner_a_list.json()["items"]] == ["Owner A property"]
    assert client.get(f"/api/v1/properties/{prop_b.json()['id']}").status_code == 404
    cross_owner_room = client.post(
        f"/api/v1/properties/{prop_b.json()['id']}/rooms",
        headers={**ORIGIN, "X-CSRF-Token": csrf_a, "X-Owner-Id": "owner-b"},
        data={"payload": json.dumps({
            "name": "Attempted room",
            "room_number": "FOREIGN-01",
            "bed_count": 1,
            "room_style": "standard",
            "bathroom_access": "shared",
            "rent_amount": "5000.00",
            "status": "available",
        })},
        files={"image": image_upload()},
    )
    assert cross_owner_room.status_code == 404

    client.cookies.clear()
    client.cookies.set(COOKIE_NAME, cookie_b)
    owner_b_list = client.get("/api/v1/properties")
    assert [item["name"] for item in owner_b_list.json()["items"]] == ["Owner B property"]


def test_logout_revokes_session_and_requires_csrf(client):
    csrf_token, _ = register(client, f"{uuid4()}@example.test")
    denied = client.post("/api/v1/auth/logout", headers=ORIGIN)
    assert denied.status_code == 403
    logged_out = client.post(
        "/api/v1/auth/logout",
        headers={**ORIGIN, "X-CSRF-Token": csrf_token},
    )
    assert logged_out.status_code == 204
    assert client.get("/api/v1/properties").status_code == 401


def test_reviewer_logout_revokes_session_and_clears_cookie(client, database_session):
    from app.core.security import create_session
    from app.db.models import User

    reviewer = User(
        email=f"reviewer-{uuid4()}@example.test",
        password_hash="test-hash",
        platform_role="verification_reviewer",
    )
    database_session.add(reviewer)
    database_session.flush()
    _, raw_cookie, _ = create_session(database_session, reviewer)
    database_session.commit()

    client.cookies.clear()
    client.cookies.set(COOKIE_NAME, raw_cookie)
    before_logout = client.get("/api/v1/auth/session")
    assert before_logout.status_code == 200
    assert before_logout.json()["platform_role"] == "verification_reviewer"

    logged_out = client.post(
        "/api/v1/auth/logout",
        headers={**ORIGIN, "X-CSRF-Token": before_logout.json()["csrf_token"]},
    )
    assert logged_out.status_code == 204
    assert COOKIE_NAME in logged_out.headers.get("set-cookie", "")
    assert client.get("/api/v1/auth/session").status_code == 401


def test_login_rate_limit_window_progression_and_expiry(database_session):
    from app.core.rate_limit import (
        account_key,
        check_login_allowed,
        record_login_failure,
        source_key,
    )
    from fastapi import HTTPException

    email = f"{uuid4()}@example.test"
    account_digest = account_key(email)
    source_digest = source_key("198.51.100.40")
    start = datetime.now(timezone.utc)

    failure_times = [start, start + timedelta(seconds=1), start + timedelta(seconds=2),
                     start + timedelta(seconds=4), start + timedelta(seconds=8)]
    for attempt_time in failure_times:
        check_login_allowed(database_session, account_digest, source_digest, attempt_time)
        record_login_failure(database_session, account_digest, source_digest, attempt_time)
        database_session.commit()

    with pytest.raises(HTTPException) as blocked:
        check_login_allowed(
            database_session,
            account_digest,
            source_digest,
            start + timedelta(minutes=14),
        )
    assert blocked.value.status_code == 429
    database_session.rollback()

    check_login_allowed(
        database_session,
        account_digest,
        source_digest,
        start + timedelta(minutes=15, seconds=1),
    )
    database_session.rollback()


def test_source_rate_limit_is_shared_and_expires_after_its_window(database_session):
    from app.core.rate_limit import account_key, check_login_allowed, record_login_failure, source_key
    from fastapi import HTTPException

    source_digest = source_key("198.51.100.42")
    start = datetime.now(timezone.utc)
    for index in range(30):
        record_login_failure(
            database_session,
            account_key(f"source-test-{index}@example.test"),
            source_digest,
            start,
        )
    database_session.commit()

    with pytest.raises(HTTPException) as blocked:
        check_login_allowed(
            database_session,
            account_key("source-test-next@example.test"),
            source_digest,
            start + timedelta(minutes=14),
        )
    assert blocked.value.status_code == 429
    database_session.rollback()

    check_login_allowed(
        database_session,
        account_key("source-test-next@example.test"),
        source_digest,
        start + timedelta(minutes=15, seconds=1),
    )
    database_session.rollback()


def test_password_change_revokes_all_sessions(client):
    email = f"{uuid4()}@example.test"
    csrf_token, _ = register(client, email)
    changed = client.post(
        "/api/v1/auth/password",
        headers={**ORIGIN, "X-CSRF-Token": csrf_token},
        json={"current_password": PASSWORD, "new_password": "New correct horse battery 2026!"},
    )
    assert changed.status_code == 204
    assert client.get("/api/v1/properties").status_code == 401


def test_password_reset_request_is_generic_and_stores_only_token_digest(
    client, database_session, monkeypatch
):
    from app.core.security import token_digest
    from app.db.models import LoginAttempt, PasswordResetToken
    from app.routers import auth as auth_router

    monkeypatch.setattr(auth_router, "ensure_password_reset_available", lambda: None)
    deliveries: list[tuple[str, str, object]] = []
    monkeypatch.setattr(
        auth_router,
        "send_password_reset_email",
        lambda email, token, token_id: deliveries.append((email, token, token_id)),
    )
    email = f"{uuid4()}@example.test"
    register(client, email)

    unknown = client.post(
        "/api/v1/auth/password/reset/request",
        headers=ORIGIN,
        json={"email": f"unknown-{uuid4()}@example.test"},
    )
    assert unknown.status_code == 202
    unknown_body = unknown.json()

    # Clear only the inter-request delay so the same source can exercise a
    # different address without sleeping in the test.
    for attempt in database_session.scalars(
        select(LoginAttempt).where(LoginAttempt.key_type == "password_reset_source")
    ):
        attempt.next_allowed_at = datetime.now(timezone.utc) - timedelta(seconds=1)
    database_session.commit()

    known = client.post(
        "/api/v1/auth/password/reset/request",
        headers=ORIGIN,
        json={"email": email.upper()},
    )
    assert known.status_code == 202
    assert known.json() == unknown_body
    assert len(deliveries) == 1
    delivered_email, raw_token, token_id = deliveries[0]
    assert delivered_email == email
    stored = database_session.get(PasswordResetToken, token_id)
    assert stored is not None
    assert stored.token_hash == token_digest(raw_token)
    assert raw_token not in stored.token_hash


def test_password_reset_expires_rejects_replay_and_revokes_sessions(
    client, database_session, monkeypatch
):
    from app.core.security import token_digest, utc_now
    from app.db.models import LoginAttempt, PasswordResetToken
    from app.routers import auth as auth_router

    monkeypatch.setattr(auth_router, "ensure_password_reset_available", lambda: None)
    deliveries: list[tuple[str, str, object]] = []
    monkeypatch.setattr(
        auth_router,
        "send_password_reset_email",
        lambda email, token, token_id: deliveries.append((email, token, token_id)),
    )
    email = f"{uuid4()}@example.test"
    csrf_token, _ = register(client, email)

    requested = client.post(
        "/api/v1/auth/password/reset/request",
        headers=ORIGIN,
        json={"email": email},
    )
    assert requested.status_code == 202
    first_token = deliveries[-1][1]
    first_record = database_session.scalar(
        select(PasswordResetToken).where(
            PasswordResetToken.token_hash == token_digest(first_token)
        )
    )
    assert first_record is not None
    first_record.created_at = utc_now() - timedelta(minutes=2)
    first_record.expires_at = utc_now() - timedelta(seconds=1)
    database_session.commit()

    expired = client.post(
        "/api/v1/auth/password/reset/confirm",
        headers=ORIGIN,
        json={"token": first_token, "new_password": "New safe password 2026!"},
    )
    assert expired.status_code == 400

    for attempt in database_session.scalars(
        select(LoginAttempt).where(
            LoginAttempt.key_type.in_(["password_reset_account", "password_reset_source"])
        )
    ):
        attempt.next_allowed_at = datetime.now(timezone.utc) - timedelta(seconds=1)
    database_session.commit()

    requested_again = client.post(
        "/api/v1/auth/password/reset/request",
        headers=ORIGIN,
        json={"email": email},
    )
    assert requested_again.status_code == 202
    second_token = deliveries[-1][1]
    new_password = "New safe password 2026!"
    confirmed = client.post(
        "/api/v1/auth/password/reset/confirm",
        headers=ORIGIN,
        json={"token": second_token, "new_password": new_password},
    )
    assert confirmed.status_code == 204
    assert client.get("/api/v1/auth/session").status_code == 401

    replay = client.post(
        "/api/v1/auth/password/reset/confirm",
        headers=ORIGIN,
        json={"token": second_token, "new_password": "Another safe password 2026!"},
    )
    assert replay.status_code == 400
    login = client.post(
        "/api/v1/auth/login",
        headers=ORIGIN,
        json={"email": email, "password": new_password},
    )
    assert login.status_code == 200


def test_renter_can_change_password_and_revoke_sessions(client):
    email = f"{uuid4()}@example.test"
    registered = client.post(
        "/api/v1/auth/renter/register",
        headers=ORIGIN,
        json={"email": email, "password": PASSWORD},
    )
    assert registered.status_code == 201
    csrf_token = registered.json()["csrf_token"]
    changed = client.post(
        "/api/v1/auth/password",
        headers={**ORIGIN, "X-CSRF-Token": csrf_token},
        json={"current_password": PASSWORD, "new_password": "Renter changed password 2026!"},
    )
    assert changed.status_code == 204
    assert client.get("/api/v1/auth/session").status_code == 401


def test_auth_and_csrf_origins_are_exact(client):
    rejected_registration = client.post(
        "/api/v1/auth/register",
        headers={"Origin": "https://untrusted.example"},
        json={"email": f"{uuid4()}@example.test", "password": PASSWORD, "invitation_token": "A" * 20},
    )
    assert rejected_registration.status_code == 403

    csrf_token, _ = register(client, f"{uuid4()}@example.test")
    rejected_write = client.post(
        "/api/v1/properties",
        headers={"Origin": "https://untrusted.example", "X-CSRF-Token": csrf_token},
        json={
            "name": "Untrusted origin",
            "address_line1": "1 Test Street",
            "barangay": "Test",
            "city": "Test City",
            "province": "Test Province",
            "postal_code": "8000",
        },
    )
    assert rejected_write.status_code == 403


def test_cors_allows_only_explicit_development_origins(client):
    allowed = client.options(
        "/api/v1/auth/login",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type,x-csrf-token",
        },
    )
    assert allowed.status_code == 200
    assert allowed.headers["access-control-allow-origin"] == "http://localhost:5173"

    for method in ("PUT", "PATCH", "DELETE"):
        allowed_update = client.options(
            "/api/v1/tenants/00000000-0000-0000-0000-000000000001",
            headers={
                "Origin": "http://localhost:5173",
                "Access-Control-Request-Method": method,
                "Access-Control-Request-Headers": "content-type,x-csrf-token",
            },
        )
        assert allowed_update.status_code == 200
        assert allowed_update.headers["access-control-allow-origin"] == "http://localhost:5173"

    denied = client.options(
        "/api/v1/auth/login",
        headers={
            "Origin": "https://untrusted.example",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert "access-control-allow-origin" not in denied.headers

def test_concurrent_login_failures_share_atomic_counters(database_session):
    from app.core.rate_limit import (
        account_key,
        check_login_allowed,
        record_login_failure,
        source_key,
    )
    from app.db.models import LoginAttempt
    from app.db.session import get_session_factory
    from fastapi import HTTPException

    account_digest = account_key(f"{uuid4()}@example.test")
    source_digest = source_key("198.51.100.41")
    now = datetime.now(timezone.utc)

    def attempt() -> str:
        with get_session_factory()() as session:
            try:
                check_login_allowed(session, account_digest, source_digest, now)
                record_login_failure(session, account_digest, source_digest, now)
                session.commit()
                return "counted"
            except HTTPException as error:
                session.rollback()
                assert error.status_code == 429
                return "throttled"

    with ThreadPoolExecutor(max_workers=2) as executor:
        outcomes = list(executor.map(lambda _: attempt(), range(2)))

    rows = database_session.scalars(
        select(LoginAttempt).where(LoginAttempt.key_digest.in_([account_digest, source_digest]))
    ).all()
    assert outcomes.count("counted") == 1
    assert outcomes.count("throttled") == 1
    assert {row.failure_count for row in rows} == {1}


def test_cleanup_removes_only_expired_login_attempt_records(database_session):
    from app.core.rate_limit import cleanup_login_attempts
    from app.db.models import LoginAttempt

    now = datetime.now(timezone.utc)
    expired = LoginAttempt(
        key_type="account",
        key_digest=uuid4().hex * 2,
        window_started_at=now - timedelta(days=2),
        failure_count=1,
        next_allowed_at=now - timedelta(days=2),
        expires_at=now - timedelta(seconds=1),
    )
    fresh = LoginAttempt(
        key_type="account",
        key_digest=uuid4().hex * 2,
        window_started_at=now,
        failure_count=1,
        next_allowed_at=now + timedelta(seconds=1),
        expires_at=now + timedelta(hours=24),
    )
    database_session.add_all([expired, fresh])
    database_session.commit()

    assert cleanup_login_attempts(database_session, now) == 1
    database_session.commit()
    assert database_session.get(LoginAttempt, expired.id) is None
    assert database_session.get(LoginAttempt, fresh.id) is not None
