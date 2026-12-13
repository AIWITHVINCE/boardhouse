from __future__ import annotations

from uuid import UUID, uuid4

from fastapi.testclient import TestClient
from sqlalchemy import select
from app.core.security import create_session, password_hash
from app.db.models import Owner, Property, User
from app.main import app

ORIGIN = {"Origin": "http://localhost:5173"}


def register_owner(client, email: str) -> str:
    from app.maintenance import issue_owner_invitation

    invitation = issue_owner_invitation(email)
    response = client.post(
        "/api/v1/auth/register",
        headers=ORIGIN,
        json={
            "email": email,
            "password": "Correct horse battery staple 2026!",
            "invitation_token": invitation,
        },
    )
    assert response.status_code == 201, response.text
    return response.json()["csrf_token"]


def test_owner_submits_required_documents_and_reviewer_approves(
    client, database_session, monkeypatch, tmp_path
):
    monkeypatch.setenv("BOARDLY_VERIFICATION_STORAGE_DIR", str(tmp_path))
    email = f"{uuid4()}@example.test"
    csrf_token = register_owner(client, email)

    national_id = client.post(
        "/api/v1/verification/documents/national_id",
        headers={**ORIGIN, "X-CSRF-Token": csrf_token},
        files={"document": ("national-id.pdf", b"%PDF-synthetic-id", "application/pdf")},
    )
    assert national_id.status_code == 201, national_id.text

    permit = client.post(
        "/api/v1/verification/documents/business_permit",
        headers={**ORIGIN, "X-CSRF-Token": csrf_token},
        files={"document": ("permit.pdf", b"%PDF-synthetic-permit", "application/pdf")},
    )
    assert permit.status_code == 201, permit.text

    submitted = client.post(
        "/api/v1/verification/submit",
        headers={**ORIGIN, "X-CSRF-Token": csrf_token},
    )
    assert submitted.status_code == 200, submitted.text
    assert submitted.json()["status"] == "documents_submitted"

    reviewer_user = User(
        email=f"reviewer-{uuid4()}@example.test",
        password_hash=password_hash.hash("Reviewer password not used in this test!"),
        platform_role="verification_reviewer",
    )
    database_session.add(reviewer_user)
    database_session.flush()
    _, reviewer_token, reviewer_csrf = create_session(database_session, reviewer_user)
    database_session.commit()

    reviewer_client = TestClient(app, base_url="http://testserver")
    reviewer_client.cookies.set("boardly_session_dev", reviewer_token)
    cases = reviewer_client.get("/api/v1/verification/reviewer/cases")
    assert cases.status_code == 200, cases.text
    case = submitted.json()

    decision = reviewer_client.post(
        f"/api/v1/verification/reviewer/cases/{case['id']}/decision",
        headers={**ORIGIN, "X-CSRF-Token": reviewer_csrf},
        json={"decision": "approved", "reason": "Synthetic documents reviewed."},
    )
    assert decision.status_code == 200, decision.text
    assert decision.json()["status"] == "verified"

    session = client.get("/api/v1/auth/session")
    assert session.status_code == 200
    assert session.json()["verification_status"] == "verified"
    assert session.json()["is_verified"] is True


def test_owner_cannot_access_reviewer_cases(client):
    email = f"{uuid4()}@example.test"
    csrf_token = register_owner(client, email)
    response = client.get("/api/v1/verification/reviewer/cases")
    assert response.status_code == 403
    assert "staff access" in response.json()["detail"]
    assert csrf_token


def test_reviewer_can_suspend_a_case(client, database_session, monkeypatch, tmp_path):
    monkeypatch.setenv("BOARDLY_VERIFICATION_STORAGE_DIR", str(tmp_path))
    email = f"{uuid4()}@example.test"
    csrf_token = register_owner(client, email)

    client.post(
        "/api/v1/verification/documents/national_id",
        headers={**ORIGIN, "X-CSRF-Token": csrf_token},
        files={"document": ("national-id.pdf", b"%PDF-synthetic-id", "application/pdf")},
    )
    client.post(
        "/api/v1/verification/documents/business_permit",
        headers={**ORIGIN, "X-CSRF-Token": csrf_token},
        files={"document": ("permit.pdf", b"%PDF-synthetic-permit", "application/pdf")},
    )
    submitted = client.post(
        "/api/v1/verification/submit",
        headers={**ORIGIN, "X-CSRF-Token": csrf_token},
    )
    case_id = submitted.json()["id"]

    reviewer_user = User(
        email=f"reviewer-{uuid4()}@example.test",
        password_hash=password_hash.hash("Reviewer password not used in this test!"),
        platform_role="verification_reviewer",
    )
    database_session.add(reviewer_user)
    database_session.flush()
    _, reviewer_token, reviewer_csrf = create_session(database_session, reviewer_user)
    database_session.commit()

    reviewer_client = TestClient(app, base_url="http://testserver")
    reviewer_client.cookies.set("boardly_session_dev", reviewer_token)
    response = reviewer_client.post(
        f"/api/v1/verification/reviewer/cases/{case_id}/decision",
        headers={**ORIGIN, "X-CSRF-Token": reviewer_csrf},
        json={"decision": "suspended", "reason": "Suspended pending compliance review."},
    )
    assert response.status_code == 200, response.text
    assert response.json()["status"] == "suspended"

    session = client.get("/api/v1/auth/session")
    assert session.status_code == 200
    assert session.json()["verification_status"] == "suspended"
    assert session.json()["is_verified"] is False


def test_unverified_owner_cannot_publish_and_public_api_hides_unverified_properties(
    client, database_session
):
    from test_auth_api import create_property, create_room

    email = f"{uuid4()}@example.test"
    csrf_token = register_owner(client, email)
    blocked_create = create_property(
        client,
        "Unverified Active Property",
        csrf_token,
        status="active",
    )
    assert blocked_create.status_code == 403
    assert "verification" in blocked_create.json()["detail"].lower()

    draft = create_property(client, "Synthetic Verification House", csrf_token)
    assert draft.status_code == 201, draft.text
    property_id = draft.json()["id"]
    headers = {**ORIGIN, "X-CSRF-Token": csrf_token}
    room = create_room(client, property_id, csrf_token, name="Available synthetic room", rent_amount="5000.00")
    assert room.status_code == 201, room.text

    blocked_update = client.patch(
        f"/api/v1/properties/{property_id}",
        headers=headers,
        json={"status": "active"},
    )
    assert blocked_update.status_code == 403

    owner = database_session.scalar(select(Owner).join(User).where(User.email == email))
    # Set an active record directly to model stale data or a path that predates the publish guard.
    property_record = database_session.get(Property, UUID(property_id))
    assert owner is not None and property_record is not None
    property_record.status = "active"
    database_session.commit()
    assert client.get("/api/v1/public/listings").json()["items"] == []

    owner.verification_status = "verified"
    database_session.commit()
    published = client.patch(
        f"/api/v1/properties/{property_id}",
        headers=headers,
        json={"status": "active"},
    )
    assert published.status_code == 200, published.text
    public_items = client.get("/api/v1/public/listings").json()["items"]
    assert [item["id"] for item in public_items] == [property_id]
    assert public_items[0]["available_rooms"] == 1


def test_submission_requires_both_documents(client, monkeypatch, tmp_path):
    monkeypatch.setenv("BOARDLY_VERIFICATION_STORAGE_DIR", str(tmp_path))
    csrf_token = register_owner(client, f"{uuid4()}@example.test")
    client.post(
        "/api/v1/verification/documents/national_id",
        headers={**ORIGIN, "X-CSRF-Token": csrf_token},
        files={"document": ("national-id.pdf", b"%PDF-synthetic-id", "application/pdf")},
    )
    response = client.post(
        "/api/v1/verification/submit",
        headers={**ORIGIN, "X-CSRF-Token": csrf_token},
    )
    assert response.status_code == 422
    assert "business permit" in response.json()["detail"]


def test_reviewer_note_and_document_statuses_reset_on_resubmission(
    client, database_session, monkeypatch, tmp_path
):
    monkeypatch.setenv("BOARDLY_VERIFICATION_STORAGE_DIR", str(tmp_path))
    email = f"{uuid4()}@example.test"
    csrf_token = register_owner(client, email)

    client.post(
        "/api/v1/verification/documents/national_id",
        headers={**ORIGIN, "X-CSRF-Token": csrf_token},
        files={"document": ("national-id.pdf", b"%PDF-synthetic-id", "application/pdf")},
    )
    client.post(
        "/api/v1/verification/documents/business_permit",
        headers={**ORIGIN, "X-CSRF-Token": csrf_token},
        files={"document": ("permit.pdf", b"%PDF-synthetic-permit", "application/pdf")},
    )
    submitted = client.post(
        "/api/v1/verification/submit",
        headers={**ORIGIN, "X-CSRF-Token": csrf_token},
    )
    case_id = submitted.json()["id"]

    reviewer_user = User(
        email=f"reviewer-{uuid4()}@example.test",
        password_hash=password_hash.hash("Reviewer password not used in this test!"),
        platform_role="verification_reviewer",
    )
    database_session.add(reviewer_user)
    database_session.flush()
    _, reviewer_token, reviewer_csrf = create_session(database_session, reviewer_user)
    database_session.commit()

    reviewer_client = TestClient(app, base_url="http://testserver")
    reviewer_client.cookies.set("boardly_session_dev", reviewer_token)
    rejected = reviewer_client.post(
        f"/api/v1/verification/reviewer/cases/{case_id}/decision",
        headers={**ORIGIN, "X-CSRF-Token": reviewer_csrf},
        json={"decision": "rejected", "reason": "Please upload clearer scans."},
    )
    assert rejected.status_code == 200, rejected.text
    owner_case = client.get("/api/v1/verification/me")
    assert owner_case.status_code == 200
    assert owner_case.json()["reviewer_note"] == "Please upload clearer scans."

    client.post(
        "/api/v1/verification/documents/national_id",
        headers={**ORIGIN, "X-CSRF-Token": csrf_token},
        files={"document": ("national-id-v2.pdf", b"%PDF-synthetic-id-v2", "application/pdf")},
    )
    client.post(
        "/api/v1/verification/documents/business_permit",
        headers={**ORIGIN, "X-CSRF-Token": csrf_token},
        files={"document": ("permit-v2.pdf", b"%PDF-synthetic-permit-v2", "application/pdf")},
    )
    resubmitted = client.post(
        "/api/v1/verification/submit",
        headers={**ORIGIN, "X-CSRF-Token": csrf_token},
    )
    assert resubmitted.status_code == 200, resubmitted.text
    payload = resubmitted.json()
    assert payload["status"] == "documents_submitted"
    assert payload["reviewer_note"] is None
    assert all(document["status"] == "uploaded" for document in payload["documents"])
