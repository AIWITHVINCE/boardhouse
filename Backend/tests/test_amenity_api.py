from __future__ import annotations

from uuid import uuid4

import pytest
from sqlalchemy import select

from test_auth_api import ORIGIN, create_property, create_room as upload_room, register


def create_room(client, csrf: str, property_id: str, amenities: list[str] | None = None):
    response = upload_room(client, property_id, csrf, name="Synthetic Amenity Room", rent_amount="7200.00", **({"amenities": amenities} if amenities is not None else {}))
    assert response.status_code == 201, response.text
    return response.json()


def test_amenities_create_get_replace_omit_and_clear(client):
    csrf, _ = register(client, f"{uuid4()}@example.test")
    created = create_property(
        client,
        "Synthetic Amenity House",
        csrf,
        amenities=["wifi", "parking"],
    )
    assert created.status_code == 201, created.text
    property_record = created.json()
    assert property_record["amenities"] == ["parking", "wifi"]
    property_id = property_record["id"]
    room = create_room(client, csrf, property_id, ["wifi", "window"])
    assert room["amenities"] == ["wifi", "window"]

    # GET representations include both association scopes.
    property_get = client.get(f"/api/v1/properties/{property_id}").json()
    assert property_get["amenities"] == ["parking", "wifi"]
    assert property_get["rooms"][0]["amenities"] == ["wifi", "window"]
    room_list = client.get(f"/api/v1/properties/{property_id}/rooms").json()
    assert room_list["items"][0]["amenities"] == ["wifi", "window"]

    # Omitted PATCH amenities preserves; a supplied list replaces the full set.
    headers = {**ORIGIN, "X-CSRF-Token": csrf}
    omitted = client.patch(f"/api/v1/properties/{property_id}", headers=headers, json={"city": "Synthetic City"})
    assert omitted.status_code == 200
    assert omitted.json()["amenities"] == ["parking", "wifi"]
    replaced_property = client.patch(
        f"/api/v1/properties/{property_id}", headers=headers, json={"amenities": ["cctv", "generator"]}
    )
    assert replaced_property.status_code == 200
    assert replaced_property.json()["amenities"] == ["cctv", "generator"]
    replaced_room = client.patch(
        f"/api/v1/rooms/{room['id']}", headers=headers, json={"amenities": ["air_conditioning"]}
    )
    assert replaced_room.status_code == 200
    assert replaced_room.json()["amenities"] == ["air_conditioning"]

    cleared_property = client.patch(f"/api/v1/properties/{property_id}", headers=headers, json={"amenities": []})
    cleared_room = client.patch(f"/api/v1/rooms/{room['id']}", headers=headers, json={"amenities": []})
    assert cleared_property.status_code == 200 and cleared_property.json()["amenities"] == []
    assert cleared_room.status_code == 200 and cleared_room.json()["amenities"] == []


@pytest.mark.parametrize(
    ("scope", "value"),
    [
        ("property", ["wifi", "wifi"]),
        ("property", ["unknown_key"]),
        ("property", ["air_conditioning"]),
        ("property", None),
        ("property", "wifi"),
        ("room", ["window", "window"]),
        ("room", ["unknown_key"]),
        ("room", ["parking"]),
        ("room", None),
        ("room", {"amenity": "window"}),
    ],
)
def test_amenity_input_rejects_duplicates_unknown_wrong_scope_null_and_malformed(client, scope, value):
    csrf, _ = register(client, f"{uuid4()}@example.test")
    property_record = create_property(client, "Synthetic Validation House", csrf).json()
    room = create_room(client, csrf, property_record["id"])
    path = f"/api/v1/properties/{property_record['id']}" if scope == "property" else f"/api/v1/rooms/{room['id']}"
    response = client.patch(path, headers={**ORIGIN, "X-CSRF-Token": csrf}, json={"amenities": value})
    assert response.status_code == 422


def test_amenity_updates_require_csrf_and_are_owner_scoped(client):
    csrf_a, _ = register(client, f"{uuid4()}@example.test")
    prop = create_property(client, "Owner A Synthetic House", csrf_a, amenities=["cctv"]).json()
    room = create_room(client, csrf_a, prop["id"], ["window"])

    assert client.patch(f"/api/v1/properties/{prop['id']}", json={"amenities": []}).status_code == 403
    assert client.patch(f"/api/v1/rooms/{room['id']}", json={"amenities": []}).status_code == 403

    client.cookies.clear()
    csrf_b, _ = register(client, f"{uuid4()}@example.test")
    foreign_headers = {**ORIGIN, "X-CSRF-Token": csrf_b, "X-Owner-Id": str(uuid4())}
    foreign_property = client.patch(
        f"/api/v1/properties/{prop['id']}", headers=foreign_headers, json={"amenities": ["parking"]}
    )
    foreign_room = client.patch(
        f"/api/v1/rooms/{room['id']}", headers=foreign_headers, json={"amenities": ["wifi"]}
    )
    assert foreign_property.status_code == 404
    assert foreign_room.status_code == 404

    client.cookies.clear()
    csrf_a, _ = register(client, f"{uuid4()}@example.test")
    assert client.get(f"/api/v1/properties/{prop['id']}").status_code == 404
    # Data remains unchanged, verified by the owner-scoped DB rows.
    from app.db.models import PropertyAmenity, RoomAmenity

    from app.db.session import get_session_factory

    with get_session_factory()() as db:
        assert db.scalars(select(PropertyAmenity.amenity_key).where(PropertyAmenity.property_id == prop["id"])).all() == ["cctv"]
        assert db.scalars(select(RoomAmenity.amenity_key).where(RoomAmenity.room_id == room["id"])).all() == ["window"]
