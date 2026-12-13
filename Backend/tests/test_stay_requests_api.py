from __future__ import annotations

from uuid import uuid4

from sqlalchemy import select

from test_auth_api import ORIGIN, PASSWORD, create_property, create_room, register


def verify_owner(database_session, email: str) -> None:
    from app.db.models import Owner, User

    user = database_session.scalar(select(User).where(User.email == email))
    assert user is not None
    owner = database_session.scalar(select(Owner).where(Owner.user_id == user.id))
    assert owner is not None
    owner.verification_status = "verified"
    database_session.commit()


def register_renter(client, email: str) -> str:
    response = client.post(
        "/api/v1/auth/renter/register",
        headers=ORIGIN,
        json={"email": email, "password": PASSWORD},
    )
    assert response.status_code == 201, response.text
    assert response.json()["platform_role"] == "renter"
    assert response.json()["verification_status"] == "renter"
    return response.json()["csrf_token"]


def create_active_property_with_room(client, csrf_token: str, database_session, owner_email: str) -> tuple[dict, dict]:
    verify_owner(database_session, owner_email)
    property_response = create_property(
        client,
        "Request House",
        csrf_token,
        status="active",
    )
    assert property_response.status_code == 201, property_response.text
    property_record = property_response.json()
    room_response = create_room(client, property_record["id"], csrf_token, name="Room 01")
    assert room_response.status_code == 201, room_response.text
    return property_record, room_response.json()


def test_renter_can_create_and_list_only_own_stay_requests(client, database_session):
    owner_email = f"owner-{uuid4()}@example.test"
    owner_csrf, _ = register(client, owner_email)
    property_record, room = create_active_property_with_room(client, owner_csrf, database_session, owner_email)

    client.cookies.clear()
    renter_csrf = register_renter(client, f"renter-{uuid4()}@example.test")
    request_response = client.post(
        "/api/v1/public/stay-requests",
        headers={**ORIGIN, "X-CSRF-Token": renter_csrf},
        json={
            "property_id": property_record["id"],
            "room_id": room["id"],
            "renter_name": "Synthetic Renter",
            "renter_phone": "+639171234567",
            "message": "I would like to schedule a viewing.",
        },
    )
    assert request_response.status_code == 201, request_response.text
    stay_request = request_response.json()
    assert stay_request["status"] == "pending"
    assert client.get("/api/v1/renter/stay-requests").json()["items"][0]["id"] == stay_request["id"]

    client.cookies.clear()
    other_renter_csrf = register_renter(client, f"other-renter-{uuid4()}@example.test")
    assert client.get("/api/v1/renter/stay-requests").json()["items"] == []
    assert client.post(
        f"/api/v1/renter/stay-requests/{stay_request['id']}/cancel",
        headers={**ORIGIN, "X-CSRF-Token": other_renter_csrf},
    ).status_code == 404


def test_only_property_owner_can_decide_and_accepting_reserves_the_room(client, database_session):
    owner_a_email = f"owner-a-{uuid4()}@example.test"
    owner_a_csrf, _ = register(client, owner_a_email)
    property_record, room = create_active_property_with_room(client, owner_a_csrf, database_session, owner_a_email)
    client.cookies.clear()
    renter_csrf = register_renter(client, f"renter-a-{uuid4()}@example.test")
    request_response = client.post(
        "/api/v1/public/stay-requests",
        headers={**ORIGIN, "X-CSRF-Token": renter_csrf},
        json={
            "property_id": property_record["id"],
            "room_id": room["id"],
            "renter_name": "Synthetic Renter",
            "renter_phone": "+639171234567",
        },
    )
    request_id = request_response.json()["id"]

    client.cookies.clear()
    owner_b_csrf, _ = register(client, f"owner-b-{uuid4()}@example.test")
    assert client.get("/api/v1/owner/stay-requests").json()["items"] == []
    assert client.post(
        f"/api/v1/owner/stay-requests/{request_id}/accept",
        headers={**ORIGIN, "X-CSRF-Token": owner_b_csrf},
        json={"owner_response": "Not your property."},
    ).status_code == 404

    client.cookies.clear()
    owner_a_login = client.post(
        "/api/v1/auth/login",
        headers=ORIGIN,
        json={"email": owner_a_email, "password": PASSWORD},
    )
    assert owner_a_login.status_code == 200, owner_a_login.text
    original_owner_csrf = owner_a_login.json()["csrf_token"]
    accepted = client.post(
        f"/api/v1/owner/stay-requests/{request_id}/accept",
        headers={**ORIGIN, "X-CSRF-Token": original_owner_csrf},
        json={"owner_response": "Approved."},
    )
    assert accepted.status_code == 200, accepted.text
    assert accepted.json()["status"] == "accepted"
    assert client.get(f"/api/v1/properties/{property_record['id']}").json()["rooms"][0]["status"] == "reserved"
