from __future__ import annotations

from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import Owner, Property, PropertyAmenity, PropertyPolicy, Room, RoomAmenity
from app.db.session import get_db
from app.core.property_image_storage import image_path

router = APIRouter(prefix="/api/v1/public", tags=["public listings"])


def _amenity_keys_for_property(db: Session, property_id: Any) -> list[str]:
    return list(
        db.scalars(
            select(PropertyAmenity.amenity_key)
            .where(PropertyAmenity.property_id == property_id)
            .order_by(PropertyAmenity.amenity_key)
        ).all()
    )


def _amenity_keys_for_room(db: Session, room_id: Any) -> list[str]:
    return list(
        db.scalars(
            select(RoomAmenity.amenity_key)
            .where(RoomAmenity.room_id == room_id)
            .order_by(RoomAmenity.amenity_key)
        ).all()
    )


def _serialize_room(db: Session, room: Room) -> dict[str, Any]:
    return {
        "id": str(room.id),
        "name": room.name,
        "room_number": room.room_number,
        "bed_count": room.bed_count,
        "room_type": room.room_type,
        "room_style": room.room_style,
        "bathroom_access": room.bathroom_access,
        "monthly_rent": str(room.monthly_rent),
        "availability_status": room.availability_status,
        "amenities": _amenity_keys_for_room(db, room.id),
        "image_url": f"/api/v1/public/listings/rooms/{room.id}/image" if room.image_storage_key else None,
    }


@router.get("/listings/{property_id}/image")
def public_property_image(property_id: UUID, db: Session = Depends(get_db)) -> FileResponse:
    row = db.execute(
        select(Property, Owner)
        .join(Owner, Owner.id == Property.owner_id)
        .where(
            Property.id == property_id,
            Property.status == "active",
            Owner.verification_status == "verified",
        )
    ).first()
    if row is None:
        raise HTTPException(status_code=404, detail="Image not found.")
    property_record, _owner = row
    return FileResponse(
        image_path(property_record.image_storage_key),
        media_type="image/jpeg",
        headers={"Cache-Control": "public, max-age=300", "X-Content-Type-Options": "nosniff"},
    )


@router.get("/listings/rooms/{room_id}/image")
def public_room_image(room_id: UUID, db: Session = Depends(get_db)) -> FileResponse:
    row = db.execute(
        select(Room, Property, Owner)
        .join(Property, Property.id == Room.property_id)
        .join(Owner, Owner.id == Property.owner_id)
        .where(
            Room.id == room_id,
            Room.availability_status == "available",
            Property.status == "active",
            Owner.verification_status == "verified",
        )
    ).first()
    if row is None:
        raise HTTPException(status_code=404, detail="Image not found.")
    room, _property, _owner = row
    return FileResponse(
        image_path(room.image_storage_key),
        media_type="image/jpeg",
        headers={"Cache-Control": "public, max-age=300", "X-Content-Type-Options": "nosniff"},
    )


@router.get("/listings")
def list_public_listings(
    city: str | None = None,
    barangay: str | None = None,
    province: str | None = None,
    postal_code: str | None = None,
    room_type: str | None = None,
    min_rent: float | None = Query(default=None, ge=0),
    max_rent: float | None = Query(default=None, ge=0),
    amenities: list[str] = Query(default_factory=list),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    properties = db.scalars(
        select(Property)
        .join(Owner, Owner.id == Property.owner_id)
        .where(Property.status == "active")
        .where(Owner.verification_status == "verified")
        .order_by(Property.city, Property.barangay, Property.name)
    ).all()

    normalized_amenities = {value.strip().lower() for value in amenities if value and value.strip()}
    rooms_by_property: dict[str, list[dict[str, Any]]] = {}

    for property_record in properties:
        if city and property_record.city.strip().lower() != city.strip().lower():
            continue
        if barangay and property_record.barangay.strip().lower() != barangay.strip().lower():
            continue
        if province and property_record.province.strip().lower() != province.strip().lower():
            continue
        if postal_code and property_record.postal_code.strip().lower() != postal_code.strip().lower():
            continue

        room_rows = db.scalars(
            select(Room)
            .where(
                Room.property_id == property_record.id,
                Room.availability_status == "available",
            )
            .order_by(Room.monthly_rent, Room.name)
        ).all()

        filtered_rooms: list[dict[str, Any]] = []
        for room in room_rows:
            if room_type and room.room_type.lower() != room_type.strip().lower():
                continue
            if min_rent is not None and float(room.monthly_rent) < min_rent:
                continue
            if max_rent is not None and float(room.monthly_rent) > max_rent:
                continue
            room_amenities = set(_amenity_keys_for_room(db, room.id))
            if normalized_amenities and not normalized_amenities.issubset(room_amenities):
                continue
            filtered_rooms.append(_serialize_room(db, room))

        if not filtered_rooms:
            continue

        property_amenities = set(_amenity_keys_for_property(db, property_record.id))
        if normalized_amenities and not normalized_amenities.issubset(property_amenities):
            continue

        rooms_by_property[str(property_record.id)] = filtered_rooms

    items = []
    for property_record in properties:
        room_payload = rooms_by_property.get(str(property_record.id))
        if room_payload is None:
            continue
        owner = db.get(Owner, property_record.owner_id)
        policy = db.get(PropertyPolicy, property_record.id)
        items.append(
            {
                "id": str(property_record.id),
                "name": property_record.name,
                "address_line1": property_record.address_line1,
                "barangay": property_record.barangay,
                "city": property_record.city,
                "province": property_record.province,
                "postal_code": property_record.postal_code,
                "description": property_record.description,
                "image_url": f"/api/v1/public/listings/{property_record.id}/image" if property_record.image_storage_key else None,
                "curfew": policy.curfew if policy else "No curfew",
                "gender_policy": policy.gender_policy if policy else "All genders",
                "owner_phone": owner.phone_number if owner and owner.phone_public else None,
                "amenities": _amenity_keys_for_property(db, property_record.id),
                "available_rooms": len(room_payload),
                "rooms": room_payload,
            }
        )

    return {"items": items, "count": len(items)}
