from __future__ import annotations

import logging
from datetime import date, datetime, timezone
from decimal import Decimal
from uuid import UUID, uuid4

from sqlalchemy import select

from test_auth_api import ORIGIN, PASSWORD, create_property, create_room, register


def create_property_with_rooms(client, csrf_token: str, name: str, room_names: tuple[str, ...]):
    property_response = create_property(client, name, csrf_token)
    assert property_response.status_code == 201, property_response.text
    property_id = property_response.json()["id"]
    rooms = []
    for room_name in room_names:
        room_response = create_room(client, property_id, csrf_token, name=room_name)
        assert room_response.status_code == 201, room_response.text
        rooms.append(room_response.json())
    return property_id, rooms


def create_tenant(client, csrf_token: str, full_name: str = "Synthetic Tenant", phone_number: str | None = None):
    response = client.post(
        "/api/v1/tenants",
        headers={**ORIGIN, "X-CSRF-Token": csrf_token},
        json={
            "full_name": full_name,
            "phone_number": phone_number,
            "privacy_notice_communicated": True,
        },
    )
    assert response.status_code == 201, response.text
    return response


def start_assignment(client, csrf_token: str, room_id: str, tenant_id: str):
    return client.post(
        f"/api/v1/rooms/{room_id}/assignments",
        headers={**ORIGIN, "X-CSRF-Token": csrf_token},
        json={
            "tenant_id": tenant_id,
            "start_date": datetime.now(timezone.utc).date().isoformat(),
            "agreed_rent": "6500.00",
        },
    )


def test_tenant_validation_requires_notice_and_allows_owner_local_reuse(client):
    csrf_token, _ = register(client, f"{uuid4()}@example.test")
    invalid_payloads = [
        {"full_name": "Synthetic Tenant", "phone_number": None},
        {"full_name": "Synthetic Tenant", "phone_number": None, "privacy_notice_communicated": False},
        {"full_name": "  ", "phone_number": None, "privacy_notice_communicated": True},
        {"full_name": "Synthetic\nTenant", "phone_number": None, "privacy_notice_communicated": True},
        {"full_name": "Synthetic Tenant", "phone_number": "09171234567", "privacy_notice_communicated": True},
        {"full_name": "Synthetic Tenant", "phone_number": None, "privacy_notice_communicated": True, "owner_id": str(uuid4())},
    ]
    for payload in invalid_payloads:
        response = client.post(
            "/api/v1/tenants",
            headers={**ORIGIN, "X-CSRF-Token": csrf_token},
            json=payload,
        )
        assert response.status_code == 422

    first = create_tenant(client, csrf_token, "Synthetic Tenant", "+639171234567").json()
    second = create_tenant(client, csrf_token, "Synthetic Tenant").json()
    assert first["id"] != second["id"]
    assert first["phone_number"] == "+639171234567"
    assert first["privacy_notice_acknowledged_at"]
    assert client.get("/api/v1/tenants").json()["items"]
    removed = client.delete(
        f"/api/v1/tenants/{second['id']}",
        headers={**ORIGIN, "X-CSRF-Token": csrf_token},
    )
    assert removed.status_code == 204
    assert client.get(f"/api/v1/tenants/{second['id']}").status_code == 404


def test_tenant_reads_writes_and_tenant_audit_are_owner_scoped(client):
    csrf_a, _ = register(client, f"{uuid4()}@example.test")
    tenant_a = create_tenant(client, csrf_a).json()
    _, rooms_b = create_property_with_rooms(client, csrf_a, "Owner A property", ("Room A",))

    client.cookies.clear()
    csrf_b, _ = register(client, f"{uuid4()}@example.test")
    tenant_b = create_tenant(client, csrf_b, "Owner B synthetic tenant").json()
    _, rooms_b = create_property_with_rooms(client, csrf_b, "Owner B property", ("Room B",))

    assert client.get(f"/api/v1/tenants/{tenant_a['id']}").status_code == 404
    assert client.patch(
        f"/api/v1/tenants/{tenant_a['id']}",
        headers={**ORIGIN, "X-CSRF-Token": csrf_b},
        json={"full_name": "Changed by another owner"},
    ).status_code == 404
    assert client.post(
        f"/api/v1/tenants/{tenant_a['id']}/archive",
        headers={**ORIGIN, "X-CSRF-Token": csrf_b},
    ).status_code == 404
    assert client.get(f"/api/v1/tenants/{tenant_a['id']}/audit-events").status_code == 404
    foreign_assignment = start_assignment(client, csrf_b, rooms_b[0]["id"], tenant_a["id"])
    assert foreign_assignment.status_code == 404
    own_assignment = start_assignment(client, csrf_b, rooms_b[0]["id"], tenant_b["id"])
    assert own_assignment.status_code == 201


def test_active_assignment_blocks_archive_delete_and_anonymization_and_history_is_preserved(
    client, database_session
):
    from app.db.models import Owner, RentCharge, RoomAssignment, Tenant, User

    email = f"{uuid4()}@example.test"
    csrf_token, _ = register(client, email)
    tenant = create_tenant(client, csrf_token, "Synthetic History Tenant", "+639171234567").json()
    _, rooms = create_property_with_rooms(client, csrf_token, "Synthetic House", ("Room History",))
    assignment_response = start_assignment(client, csrf_token, rooms[0]["id"], tenant["id"])
    assert assignment_response.status_code == 201, assignment_response.text
    assignment_id = assignment_response.json()["id"]
    tenant_id = tenant["id"]

    active_block = client.post(
        f"/api/v1/tenants/{tenant_id}/archive",
        headers={**ORIGIN, "X-CSRF-Token": csrf_token},
    )
    assert active_block.status_code == 409
    assert client.delete(
        f"/api/v1/tenants/{tenant_id}",
        headers={**ORIGIN, "X-CSRF-Token": csrf_token},
    ).status_code == 409
    assert client.post(
        f"/api/v1/tenants/{tenant_id}/anonymize",
        headers={**ORIGIN, "X-CSRF-Token": csrf_token},
        json={"retention_reviewed": True, "no_identifiable_data_needed": True},
    ).status_code == 409

    user = database_session.scalar(select(User).where(User.email == email))
    owner = database_session.scalar(select(Owner).where(Owner.user_id == user.id))
    database_session.add(
        RentCharge(
            assignment_id=assignment_id,
            owner_id=owner.id,
            period="2026-10",
            due_date=date(2026, 10, 31),
            amount=Decimal("6500.00"),
            created_by_user_id=user.id,
        )
    )
    database_session.commit()

    ended = client.post(
        f"/api/v1/assignments/{assignment_id}/end",
        headers={**ORIGIN, "X-CSRF-Token": csrf_token},
        json={"end_date": datetime.now(timezone.utc).date().isoformat()},
    )
    assert ended.status_code == 200
    assert ended.json()["state"] == "ended"
    property_response = client.get(f"/api/v1/properties/{rooms[0]['property_id']}")
    assert property_response.json()["rooms"][0]["status"] == "available"

    archived = client.post(
        f"/api/v1/tenants/{tenant_id}/archive",
        headers={**ORIGIN, "X-CSRF-Token": csrf_token},
    )
    assert archived.status_code == 200
    assert tenant_id not in {item["id"] for item in client.get("/api/v1/tenants").json()["items"]}
    assert tenant_id in {item["id"] for item in client.get("/api/v1/tenants?include_archived=true").json()["items"]}
    restored = client.post(
        f"/api/v1/tenants/{tenant_id}/restore",
        headers={**ORIGIN, "X-CSRF-Token": csrf_token},
    )
    assert restored.status_code == 200
    assert restored.json()["archived_at"] is None
    archived_again = client.post(
        f"/api/v1/tenants/{tenant_id}/archive",
        headers={**ORIGIN, "X-CSRF-Token": csrf_token},
    )
    assert archived_again.status_code == 200

    anonymized = client.post(
        f"/api/v1/tenants/{tenant_id}/anonymize",
        headers={**ORIGIN, "X-CSRF-Token": csrf_token},
        json={"retention_reviewed": True, "no_identifiable_data_needed": True},
    )
    assert anonymized.status_code == 200
    assert anonymized.json()["full_name"] == "Former tenant"
    assert anonymized.json()["phone_number"] is None
    assert anonymized.json()["anonymized_at"]
    assert client.patch(
        f"/api/v1/tenants/{tenant_id}",
        headers={**ORIGIN, "X-CSRF-Token": csrf_token},
        json={"full_name": "Reidentify this record"},
    ).status_code == 409
    assert client.delete(
        f"/api/v1/tenants/{tenant_id}",
        headers={**ORIGIN, "X-CSRF-Token": csrf_token},
    ).status_code == 409

    persisted_tenant = database_session.get(Tenant, UUID(tenant_id))
    persisted_assignment = database_session.get(RoomAssignment, UUID(assignment_id))
    assert persisted_tenant.full_name == "Former tenant"
    assert persisted_tenant.phone_number is None
    assert persisted_assignment.state == "ended"
    assert persisted_assignment.tenant_id == persisted_tenant.id
    assert database_session.scalar(select(RentCharge).where(RentCharge.assignment_id == assignment_id)) is not None

    events = client.get(f"/api/v1/tenants/{tenant_id}/audit-events").json()["items"]
    assert {event["action"] for event in events} >= {
        "tenant_created_notice_acknowledged",
        "tenant_archived",
        "tenant_identifiers_anonymized_after_retention_review",
    }
    assert all("Synthetic History Tenant" not in str(event) and "+639171234567" not in str(event) for event in events)


def test_assignment_start_transfer_and_end_preserve_history_and_derive_occupancy(client, database_session):
    from app.db.models import RoomAssignment

    csrf_token, _ = register(client, f"{uuid4()}@example.test")
    tenant = create_tenant(client, csrf_token).json()
    _, rooms = create_property_with_rooms(client, csrf_token, "Transfer House", ("Room One", "Room Two"))

    started = start_assignment(client, csrf_token, rooms[0]["id"], tenant["id"])
    assert started.status_code == 201
    original_id = started.json()["id"]
    assert started.json()["tenant_name"] == "Synthetic Tenant"
    assert client.get(f"/api/v1/properties/{rooms[0]['property_id']}").json()["rooms"][0]["status"] == "occupied"

    duplicate = start_assignment(client, csrf_token, rooms[0]["id"], tenant["id"])
    assert duplicate.status_code == 409

    transferred = client.post(
        f"/api/v1/assignments/{original_id}/transfer",
        headers={**ORIGIN, "X-CSRF-Token": csrf_token},
        json={
            "new_room_id": rooms[1]["id"],
            "effective_date": datetime.now(timezone.utc).date().isoformat(),
            "agreed_rent": "7000.00",
        },
    )
    assert transferred.status_code == 201, transferred.text
    new_id = transferred.json()["id"]
    assert transferred.json()["room_id"] == rooms[1]["id"]
    with database_session.no_autoflush:
        original = database_session.get(RoomAssignment, original_id)
    database_session.refresh(original)
    assert original.state == "ended"
    assert str(original.tenant_id) == tenant["id"]
    assert str(original.room_id) == rooms[0]["id"]
    assert client.get(f"/api/v1/properties/{rooms[0]['property_id']}").json()["rooms"][0]["status"] == "available"

    active_assignments = client.get("/api/v1/assignments?state=active").json()["items"]
    assert [item["id"] for item in active_assignments] == [new_id]
    assert client.get(f"/api/v1/properties/{rooms[0]['property_id']}").json()["rooms"][1]["status"] == "occupied"


def test_owner_property_and_room_updates_validate_scope_csrf_and_occupancy(client):
    csrf_a, _ = register(client, f"{uuid4()}@example.test")
    property_response = create_property(client, "Update House", csrf_a)
    assert property_response.status_code == 201
    property_record = property_response.json()
    property_id = property_record["id"]
    rooms = create_room(client, property_id, csrf_a, name="Update Room")
    assert rooms.status_code == 201
    room = rooms.json()

    assert client.patch(f"/api/v1/properties/{property_id}", json={"name": "No CSRF"}).status_code == 403
    assert client.patch(f"/api/v1/rooms/{room['id']}", json={"name": "No CSRF"}).status_code == 403
    invalid_property = client.patch(
        f"/api/v1/properties/{property_id}",
        headers={**ORIGIN, "X-CSRF-Token": csrf_a},
        json={"name": "   "},
    )
    assert invalid_property.status_code == 422
    invalid_room = client.patch(
        f"/api/v1/rooms/{room['id']}",
        headers={**ORIGIN, "X-CSRF-Token": csrf_a},
        json={"rent_amount": "0.00"},
    )
    assert invalid_room.status_code == 422

    tenant = create_tenant(client, csrf_a, "Synthetic Update Tenant").json()
    started = start_assignment(client, csrf_a, room["id"], tenant["id"])
    assert started.status_code == 201
    occupancy = client.get(f"/api/v1/properties/{property_id}").json()["rooms"][0]
    assert occupancy["status"] == "occupied"
    assert occupancy["availability_status"] == "available"

    cannot_mark_available = client.patch(
        f"/api/v1/rooms/{room['id']}",
        headers={**ORIGIN, "X-CSRF-Token": csrf_a},
        json={"status": "available"},
    )
    assert cannot_mark_available.status_code == 409
    updated_property = client.patch(
        f"/api/v1/properties/{property_id}",
        headers={**ORIGIN, "X-CSRF-Token": csrf_a},
        json={"name": "Updated House", "city": "Cebu City", "description": "Updated synthetic details"},
    )
    assert updated_property.status_code == 200, updated_property.text
    assert updated_property.json()["name"] == "Updated House"
    assert updated_property.json()["city"] == "Cebu City"
    updated_room = client.patch(
        f"/api/v1/rooms/{room['id']}",
        headers={**ORIGIN, "X-CSRF-Token": csrf_a},
        json={"name": "Updated Room", "room_style": "studio", "bathroom_access": "private", "rent_amount": "8200.50"},
    )
    assert updated_room.status_code == 200, updated_room.text
    assert updated_room.json()["name"] == "Updated Room"
    assert updated_room.json()["rent_amount"] == 8200.5
    assert updated_room.json()["status"] == "occupied"

    client.cookies.clear()
    csrf_b, _ = register(client, f"{uuid4()}@example.test")
    for path, payload in (
        (f"/api/v1/properties/{property_id}", {"name": "Foreign Update"}),
        (f"/api/v1/rooms/{room['id']}", {"name": "Foreign Room Update"}),
    ):
        response = client.patch(path, headers={**ORIGIN, "X-CSRF-Token": csrf_b}, json=payload)
        assert response.status_code == 404



def test_tenant_names_and_phone_numbers_are_not_written_to_operational_logs(client, caplog):
    tenant_name = "Synthetic Private Tenant"
    tenant_phone = "+639171234567"
    csrf_token, _ = register(client, f"{uuid4()}@example.test")
    with caplog.at_level(logging.INFO, logger="boardly.http"):
        created = create_tenant(client, csrf_token, tenant_name, tenant_phone)
    assert created.status_code == 201
    operational_logs = "\n".join(record.getMessage() for record in caplog.records)
    assert tenant_name not in operational_logs
    assert tenant_phone not in operational_logs
