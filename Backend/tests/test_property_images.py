from __future__ import annotations

import json
from uuid import UUID, uuid4

from app.db.models import Owner, Property, User
from test_auth_api import ORIGIN, create_property, create_room, register


def test_owner_images_are_saved_private_and_scoped(client, database_session):
    email_a = f"image-owner-a-{uuid4()}@example.test"
    csrf_a, _ = register(client, email_a)
    created_property = create_property(client, "Image Property", csrf_a)
    assert created_property.status_code == 201, created_property.text
    property_record = created_property.json()
    assert property_record["image_url"]
    property_image = client.get(property_record["image_url"])
    assert property_image.status_code == 200
    assert property_image.headers["content-type"] == "image/jpeg"

    created_room = create_room(client, property_record["id"], csrf_a, name="Photo Room")
    assert created_room.status_code == 201, created_room.text
    room_record = created_room.json()
    assert room_record["image_url"]
    assert client.get(room_record["image_url"]).status_code == 200

    client.cookies.clear()
    csrf_b, _ = register(client, f"image-owner-b-{uuid4()}@example.test")
    assert csrf_b
    assert client.get(property_record["image_url"]).status_code == 404
    assert client.get(room_record["image_url"]).status_code == 404


def test_new_property_and_room_require_an_image(client):
    csrf, _ = register(client, f"image-required-{uuid4()}@example.test")
    payload = {
        "name": "Missing image property",
        "address_line1": "1 Example Road",
        "barangay": "Sample",
        "city": "Sample City",
        "province": "Sample Province",
        "postal_code": "8000",
    }
    missing_property_image = client.post(
        "/api/v1/properties",
        headers={**ORIGIN, "X-CSRF-Token": csrf},
        data={"payload": json.dumps(payload)},
    )
    assert missing_property_image.status_code == 422
    created_property = create_property(client, "Image Required Room House", csrf)
    missing_room_image = client.post(
        f"/api/v1/properties/{created_property.json()['id']}/rooms",
        headers={**ORIGIN, "X-CSRF-Token": csrf},
        data={"payload": json.dumps({"name": "Missing image room", "room_number": "101", "bed_count": 1, "room_style": "standard", "bathroom_access": "shared", "rent_amount": 6000})},
    )
    assert missing_room_image.status_code == 422

    invalid_image = client.post(
        "/api/v1/properties",
        headers={**ORIGIN, "X-CSRF-Token": csrf},
        data={"payload": json.dumps(payload)},
        files={"image": ("fake.jpg", b"not an image", "image/jpeg")},
    )
    assert invalid_image.status_code == 422


def test_public_images_only_serve_verified_active_listings(client, database_session):
    owner_email = f"public-image-{uuid4()}@example.test"
    csrf, _ = register(client, owner_email)
    owner = database_session.query(Owner).join(User).filter(User.email == owner_email).one()
    owner.verification_status = "verified"
    database_session.commit()

    property_response = create_property(client, "Public Image House", csrf, status="active")
    assert property_response.status_code == 201, property_response.text
    property_record = property_response.json()
    room_record = create_room(client, property_record["id"], csrf, name="Public Image Room")
    assert room_record.status_code == 201, room_record.text

    public_property_image = property_record["image_url"].replace("/api/v1/properties/", "/api/v1/public/listings/")
    assert client.get(public_property_image).status_code == 200
    public_room_image = room_record.json()["image_url"].replace(
        "/api/v1/rooms/", "/api/v1/public/listings/rooms/"
    )
    assert client.get(public_room_image).status_code == 200

    property_row = database_session.get(Property, UUID(property_record["id"]))
    assert property_row is not None
    property_row.status = "inactive"
    database_session.commit()
    assert client.get(public_property_image).status_code == 404
    assert client.get(public_room_image).status_code == 404
