from __future__ import annotations

from uuid import uuid4

from sqlalchemy import select


ORIGIN = {"Origin": "http://localhost:5173"}
PASSWORD = "Correct horse battery staple 2026!"


def register_owner(client, email: str) -> str:
    from app.maintenance import issue_owner_invitation

    invitation = issue_owner_invitation(email)
    response = client.post(
        "/api/v1/auth/register",
        headers=ORIGIN,
        json={"email": email, "password": PASSWORD, "invitation_token": invitation},
    )
    assert response.status_code == 201, response.text
    return response.json()["csrf_token"]


def test_account_export_and_closure_request_are_scoped_and_non_destructive(
    client, database_session
):
    from app.db.models import AccountClosureRequest, Owner, User

    email = f"{uuid4()}@example.test"
    csrf_token = register_owner(client, email)
    user = database_session.scalar(select(User).where(User.email == email))
    assert user is not None
    owner = database_session.scalar(select(Owner).where(Owner.user_id == user.id))
    assert owner is not None
    owner.phone_number = "+639171234567"
    database_session.commit()

    export = client.get("/api/v1/account/export")
    assert export.status_code == 200
    body = export.json()
    assert body["account"]["email"] == email
    assert body["owner_profile"]["phone_number"] == "+639171234567"
    assert "tenant" in " ".join(body["not_included"]).lower()
    assert body["stay_requests"] == []

    requested = client.post(
        "/api/v1/account/closure-request",
        headers={**ORIGIN, "X-CSRF-Token": csrf_token},
    )
    assert requested.status_code == 201
    request_id = database_session.scalar(
        select(AccountClosureRequest.id).where(AccountClosureRequest.user_id == user.id)
    )
    assert request_id is not None
    assert user.account_state == "active"

    duplicate = client.post(
        "/api/v1/account/closure-request",
        headers={**ORIGIN, "X-CSRF-Token": csrf_token},
    )
    assert duplicate.status_code == 201
    assert database_session.scalar(
        select(AccountClosureRequest.id).where(
            AccountClosureRequest.user_id == user.id,
            AccountClosureRequest.status == "pending",
        )
    ) == request_id

    cancelled = client.post(
        "/api/v1/account/closure-request/cancel",
        headers={**ORIGIN, "X-CSRF-Token": csrf_token},
    )
    assert cancelled.status_code == 200
    assert cancelled.json()["request"]["status"] == "withdrawn"
    database_session.refresh(user)
    assert user.account_state == "active"


def test_account_export_requires_authentication(client):
    assert client.get("/api/v1/account/export").status_code == 401
    assert client.get("/api/v1/account/closure-request").status_code == 401
