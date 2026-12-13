from __future__ import annotations

import logging
import re
import time
from decimal import Decimal
from typing import Any
from uuid import UUID, uuid4

from fastapi import Depends, FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator, model_validator
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.logging_config import configure_logging
from app.core.property_image_storage import delete_property_image, image_path, save_property_image
from app.core.plan_access import get_owner_plan
from app.core.security import AuthenticatedOwner, get_authenticated_owner
from app.core.settings import get_settings
from app.db.models import AuditEvent, Property, PropertyAmenity, PropertyPolicy, Room, RoomAmenity, RoomAssignment, StayRequest
from app.db.queries import check_database_connection
from app.db.session import get_db
from app.routers.assignments import router as assignments_router
from app.routers.auth import router as auth_router
from app.routers.account import router as account_router
from app.routers.tenants import router as tenants_router
from app.routers.rent import router as rent_router
from app.routers.financial import router as financial_router
from app.routers.public import router as public_router
from app.routers.profile import router as profile_router
from app.routers.verification import router as verification_router
from app.routers.stay_requests import router as stay_requests_router
from app.routers.renter_tenancy import router as renter_tenancy_router


configure_logging()
logger = logging.getLogger("boardly.http")
ALLOWED_PROPERTY_STATUSES = {"draft", "active", "inactive", "archived"}
ALLOWED_ROOM_STATUSES = {"available", "reserved", "maintenance"}
ALLOWED_ROOM_STYLES = {"standard", "studio"}
ALLOWED_BATHROOM_ACCESS = {"shared", "private"}
PROPERTY_AMENITIES = {
    "cctv", "wifi", "laundry_area", "kitchen_access", "parking",
    "study_area", "water_24_7", "generator",
}
ROOM_AMENITIES = {
    "wifi", "air_conditioning", "private_bathroom", "study_desk", "wardrobe", "window",
}
ALLOWED_CURFEWS = {"No curfew", "10:00 PM", "11:00 PM", "12:00 AM"}
ALLOWED_GENDER_POLICIES = {
    "All genders", "Men only", "Women only", "Separate rooms for men and women",
}


def validate_amenities(value: Any, allowed: set[str]) -> list[str]:
    if not isinstance(value, list) or any(not isinstance(item, str) for item in value):
        raise ValueError("Amenities must be a list of amenity keys.")
    if len(value) != len(set(value)):
        raise ValueError("Duplicate amenities are not allowed.")
    if any(item not in allowed for item in value):
        raise ValueError("One or more amenity keys are unsupported for this record.")
    return value


class PropertyCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(..., min_length=1, max_length=200)
    address_line1: str = Field(..., min_length=1, max_length=500)
    barangay: str = Field(..., min_length=1, max_length=200)
    city: str = Field(..., min_length=1, max_length=200)
    province: str = Field(..., min_length=1, max_length=200)
    postal_code: str = Field(..., min_length=1, max_length=32)
    description: str = Field(default="", max_length=5000)
    status: str = "draft"
    curfew: str = "No curfew"
    gender_policy: str = "All genders"
    amenities: list[str] = Field(default_factory=list)

    @field_validator("amenities", mode="before")
    @classmethod
    def validate_property_amenities(cls, value: Any) -> list[str]:
        return validate_amenities(value, PROPERTY_AMENITIES)

    @field_validator("name", "address_line1", "barangay", "city", "province", "postal_code")
    @classmethod
    def trim_required_string(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("This field cannot be empty.")
        return cleaned

    @field_validator("description")
    @classmethod
    def trim_optional_string(cls, value: str) -> str:
        return value.strip()

    @field_validator("status")
    @classmethod
    def validate_status(cls, value: str) -> str:
        normalized = value.strip().lower()
        if normalized not in ALLOWED_PROPERTY_STATUSES:
            raise ValueError("Unsupported property status.")
        return normalized

    @field_validator("curfew")
    @classmethod
    def validate_curfew(cls, value: str) -> str:
        normalized = value.strip()
        if normalized not in ALLOWED_CURFEWS:
            raise ValueError("Unsupported curfew.")
        return normalized

    @field_validator("gender_policy")
    @classmethod
    def validate_gender_policy(cls, value: str) -> str:
        normalized = value.strip()
        if normalized not in ALLOWED_GENDER_POLICIES:
            raise ValueError("Unsupported gender policy.")
        return normalized


class RoomCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(..., min_length=1, max_length=200)
    room_number: str = Field(..., min_length=1, max_length=32)
    bed_count: int = Field(..., ge=1, le=100)
    room_style: str = "standard"
    bathroom_access: str = "shared"
    rent_amount: Decimal = Field(..., gt=0, max_digits=12, decimal_places=2)
    status: str = "available"
    amenities: list[str] = Field(default_factory=list)

    @field_validator("amenities", mode="before")
    @classmethod
    def validate_room_amenities(cls, value: Any) -> list[str]:
        return validate_amenities(value, ROOM_AMENITIES)

    @field_validator("name", "room_number", "room_style", "bathroom_access", "status")
    @classmethod
    def trim_string(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("This field cannot be empty.")
        return cleaned

    @field_validator("room_style")
    @classmethod
    def validate_room_style(cls, value: str) -> str:
        normalized = value.strip().lower()
        if normalized not in ALLOWED_ROOM_STYLES:
            raise ValueError("Unsupported room style.")
        return normalized

    @field_validator("bathroom_access")
    @classmethod
    def validate_bathroom_access(cls, value: str) -> str:
        normalized = value.strip().lower()
        if normalized not in ALLOWED_BATHROOM_ACCESS:
            raise ValueError("Unsupported bathroom access.")
        return normalized

    @field_validator("status")
    @classmethod
    def validate_status(cls, value: str) -> str:
        normalized = value.strip().lower()
        if normalized not in ALLOWED_ROOM_STATUSES:
            raise ValueError("Unsupported room status.")
        return normalized


class PropertyUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, min_length=1, max_length=200)
    address_line1: str | None = Field(default=None, min_length=1, max_length=500)
    barangay: str | None = Field(default=None, min_length=1, max_length=200)
    city: str | None = Field(default=None, min_length=1, max_length=200)
    province: str | None = Field(default=None, min_length=1, max_length=200)
    postal_code: str | None = Field(default=None, min_length=1, max_length=32)
    description: str | None = Field(default=None, max_length=5000)
    status: str | None = None
    curfew: str | None = None
    gender_policy: str | None = None
    amenities: list[str] | None = None

    @field_validator("amenities", mode="before")
    @classmethod
    def validate_property_amenities(cls, value: Any) -> list[str]:
        return validate_amenities(value, PROPERTY_AMENITIES)

    @field_validator("name", "address_line1", "barangay", "city", "province", "postal_code", "description", "status", "curfew", "gender_policy", mode="before")
    @classmethod
    def reject_explicit_null(cls, value: Any) -> Any:
        if value is None:
            raise ValueError("Use a non-null value for fields being updated.")
        return value

    @field_validator("name", "address_line1", "barangay", "city", "province", "postal_code")
    @classmethod
    def trim_required_string(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("This field cannot be empty.")
        return cleaned

    @field_validator("description")
    @classmethod
    def trim_description(cls, value: str | None) -> str | None:
        return value.strip() if value is not None else None

    @field_validator("status")
    @classmethod
    def validate_status(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip().lower()
        if normalized not in ALLOWED_PROPERTY_STATUSES:
            raise ValueError("Unsupported property status.")
        return normalized

    @field_validator("curfew")
    @classmethod
    def validate_curfew(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        if normalized not in ALLOWED_CURFEWS:
            raise ValueError("Unsupported curfew.")
        return normalized

    @field_validator("gender_policy")
    @classmethod
    def validate_gender_policy(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        if normalized not in ALLOWED_GENDER_POLICIES:
            raise ValueError("Unsupported gender policy.")
        return normalized

    @model_validator(mode="after")
    def require_an_update(self):
        if not self.model_fields_set:
            raise ValueError("Provide at least one field to update.")
        return self


class RoomUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, min_length=1, max_length=200)
    room_number: str | None = Field(default=None, min_length=1, max_length=32)
    bed_count: int | None = Field(default=None, ge=1, le=100)
    room_style: str | None = None
    bathroom_access: str | None = None
    rent_amount: Decimal | None = Field(default=None, gt=0, max_digits=12, decimal_places=2)
    status: str | None = None
    amenities: list[str] | None = None

    @field_validator("amenities", mode="before")
    @classmethod
    def validate_room_amenities(cls, value: Any) -> list[str]:
        return validate_amenities(value, ROOM_AMENITIES)

    @field_validator("name", "room_number", "bed_count", "room_style", "bathroom_access", "status", "rent_amount", mode="before")
    @classmethod
    def reject_explicit_null(cls, value: Any) -> Any:
        if value is None:
            raise ValueError("Use a non-null value for fields being updated.")
        return value

    @field_validator("name", "room_number", "room_style", "bathroom_access", "status")
    @classmethod
    def trim_string(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("This field cannot be empty.")
        return cleaned

    @field_validator("room_style")
    @classmethod
    def validate_room_style(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip().lower()
        if normalized not in ALLOWED_ROOM_STYLES:
            raise ValueError("Unsupported room style.")
        return normalized

    @field_validator("bathroom_access")
    @classmethod
    def validate_bathroom_access(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip().lower()
        if normalized not in ALLOWED_BATHROOM_ACCESS:
            raise ValueError("Unsupported bathroom access.")
        return normalized

    @field_validator("status")
    @classmethod
    def validate_status(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip().lower()
        if normalized not in ALLOWED_ROOM_STATUSES:
            raise ValueError("Unsupported room status.")
        return normalized

    @model_validator(mode="after")
    def require_an_update(self):
        if not self.model_fields_set:
            raise ValueError("Provide at least one field to update.")
        return self


def serialize_room(db: Session, room: Room, occupied: bool = False) -> dict[str, Any]:
    return {
        "id": str(room.id),
        "property_id": str(room.property_id),
        "name": room.name,
        "room_number": room.room_number,
        "bed_count": room.bed_count,
        "room_type": room.room_type,
        "room_style": room.room_style,
        "bathroom_access": room.bathroom_access,
        "rent_amount": float(room.monthly_rent),
        "availability_status": room.availability_status,
        "status": "occupied" if occupied else room.availability_status,
        "amenities": db.scalars(
            select(RoomAmenity.amenity_key)
            .where(RoomAmenity.room_id == room.id, RoomAmenity.owner_id == room.owner_id)
            .order_by(RoomAmenity.amenity_key)
        ).all(),
        "image_url": f"/api/v1/rooms/{room.id}/image" if room.image_storage_key else None,
        "created_at": room.created_at.isoformat(),
        "updated_at": room.updated_at.isoformat(),
    }


def serialize_property(db: Session, property_record: Property) -> dict[str, Any]:
    policy = db.get(PropertyPolicy, property_record.id)
    rooms = db.scalars(
        select(Room)
        .where(Room.property_id == property_record.id, Room.owner_id == property_record.owner_id)
        .order_by(Room.created_at)
    ).all()
    occupied_room_ids = set(
        db.scalars(
            select(RoomAssignment.room_id).where(
                RoomAssignment.owner_id == property_record.owner_id,
                RoomAssignment.room_id.in_([room.id for room in rooms]),
                RoomAssignment.state == "active",
            )
        ).all()
    ) if rooms else set()
    return {
        "id": str(property_record.id),
        "name": property_record.name,
        "address_line1": property_record.address_line1,
        "barangay": property_record.barangay,
        "city": property_record.city,
        "province": property_record.province,
        "postal_code": property_record.postal_code,
        "description": property_record.description,
        "image_url": f"/api/v1/properties/{property_record.id}/image" if property_record.image_storage_key else None,
        "status": property_record.status,
        "curfew": policy.curfew if policy else "No curfew",
        "gender_policy": policy.gender_policy if policy else "All genders",
        "amenities": db.scalars(
            select(PropertyAmenity.amenity_key)
            .where(
                PropertyAmenity.property_id == property_record.id,
                PropertyAmenity.owner_id == property_record.owner_id,
            )
            .order_by(PropertyAmenity.amenity_key)
        ).all(),
        "rooms": [serialize_room(db, room, room.id in occupied_room_ids) for room in rooms],
        "created_at": property_record.created_at.isoformat(),
        "updated_at": property_record.updated_at.isoformat(),
    }


def parse_form_payload(payload_json: str, schema: type[BaseModel]) -> BaseModel:
    try:
        return schema.model_validate_json(payload_json)
    except ValidationError as error:
        raise HTTPException(
            status_code=422,
            detail=error.errors(include_input=False),
        ) from error


settings = get_settings()
app = FastAPI(title="Boardly API", description="Backend API for the Boardly platform", version="0.2.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.allowed_origins),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "X-CSRF-Token"],
)
app.include_router(auth_router)
app.include_router(account_router)
app.include_router(tenants_router)
app.include_router(assignments_router)
app.include_router(rent_router)
app.include_router(financial_router)
app.include_router(public_router)
app.include_router(profile_router)
app.include_router(verification_router)
app.include_router(stay_requests_router)
app.include_router(renter_tenancy_router)


@app.exception_handler(SQLAlchemyError)
async def database_error_handler(request, error: SQLAlchemyError):
    request.state.event_category = "database_error"
    request.state.error_type = type(error).__name__
    request.state.outcome = "failure"
    return JSONResponse(status_code=500, content={"detail": "The request could not be completed."})


@app.middleware("http")
async def operational_request_log(request, call_next):
    request_id = request.headers.get("x-request-id")
    if not request_id or len(request_id) > 64 or not re.fullmatch(r"[A-Za-z0-9._-]+", request_id):
        request_id = str(uuid4())
    started = time.perf_counter()
    status_code = 500
    try:
        response = await call_next(request)
        status_code = response.status_code
        response.headers["X-Request-ID"] = request_id
        return response
    finally:
        route = request.scope.get("route")
        logger.info(
            "http_request",
            extra={
                "request_id": request_id,
                "route_template": getattr(route, "path", "unmatched"),
                "status": status_code,
                "duration_ms": round((time.perf_counter() - started) * 1000, 2),
                "event_category": getattr(request.state, "event_category", "http_request"),
                "outcome": getattr(
                    request.state,
                    "outcome",
                    "success" if status_code < 400 else "failure",
                ),
            },
        )


@app.get("/")
def home() -> dict[str, str]:
    return {"message": "Welcome to the Boardly API", "status": "running"}


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "healthy", "service": "boardly-api"}


@app.get("/ready")
def readiness_check(db: Session = Depends(get_db)) -> dict[str, str]:
    try:
        check_database_connection(db)
    except SQLAlchemyError as error:
        logger.warning("Database readiness check failed.")
        raise HTTPException(
            status_code=503,
            detail="Database is unavailable.",
        ) from error
    return {"status": "ready", "service": "boardly-api"}


@app.get("/api/v1/properties")
def list_properties(
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict[str, list[dict[str, Any]]]:
    properties = db.scalars(
        select(Property)
        .where(Property.owner_id == authenticated.owner.id)
        .order_by(Property.created_at.desc())
    ).all()
    return {"items": [serialize_property(db, property_record) for property_record in properties]}


@app.get("/api/v1/properties/{property_id}")
def get_property(
    property_id: UUID,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    property_record = db.scalar(
        select(Property).where(
            Property.id == property_id,
            Property.owner_id == authenticated.owner.id,
        )
    )
    if property_record is None:
        raise HTTPException(status_code=404, detail="Property not found.")
    return serialize_property(db, property_record)


@app.get("/api/v1/properties/{property_id}/image")
def get_owner_property_image(
    property_id: UUID,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> FileResponse:
    property_record = db.scalar(select(Property).where(
        Property.id == property_id,
        Property.owner_id == authenticated.owner.id,
    ))
    if property_record is None:
        raise HTTPException(status_code=404, detail="Property not found.")
    return FileResponse(
        image_path(property_record.image_storage_key),
        media_type="image/jpeg",
        headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"},
    )


@app.put("/api/v1/properties/{property_id}/image")
def update_property_image(
    property_id: UUID,
    image: UploadFile = File(...),
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    property_record = db.scalar(select(Property).where(
        Property.id == property_id,
        Property.owner_id == authenticated.owner.id,
    ).with_for_update())
    if property_record is None:
        raise HTTPException(status_code=404, detail="Property not found.")
    new_key = save_property_image(image)
    old_key = property_record.image_storage_key
    property_record.image_storage_key = new_key
    try:
        db.commit()
    except Exception:
        db.rollback()
        delete_property_image(new_key)
        raise
    delete_property_image(old_key)
    db.refresh(property_record)
    return serialize_property(db, property_record)


@app.post("/api/v1/properties", status_code=201)
def create_property(
    payload_json: str = Form(alias="payload"),
    image: UploadFile = File(...),
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    payload = parse_form_payload(payload_json, PropertyCreateRequest)
    if not isinstance(payload, PropertyCreateRequest):
        raise HTTPException(status_code=422, detail="Property details are invalid.")
    if payload.status == "active" and authenticated.owner.verification_status != "verified":
        raise HTTPException(
            status_code=403,
            detail="Owner verification is required to publish a property.",
        )
    plan = get_owner_plan(db, authenticated.owner.id, lock_subscription=True)
    property_count = db.scalar(
        select(func.count(Property.id)).where(Property.owner_id == authenticated.owner.id)
    ) or 0
    if plan.max_properties is not None and property_count >= plan.max_properties:
        raise HTTPException(
            status_code=403,
            detail=f"Your {plan.name} plan allows up to {plan.max_properties} property. Upgrade your plan to add another.",
        )
    image_storage_key = save_property_image(image)
    try:
        values = payload.model_dump(exclude={"amenities", "curfew", "gender_policy"})
        property_record = Property(
            owner_id=authenticated.owner.id,
            image_storage_key=image_storage_key,
            **values,
        )
        db.add(property_record)
        db.flush()
        db.add(
            PropertyPolicy(
                property_id=property_record.id,
                curfew=payload.curfew,
                gender_policy=payload.gender_policy,
            )
        )
        db.add_all(
            PropertyAmenity(property_id=property_record.id, owner_id=authenticated.owner.id, amenity_key=key)
            for key in payload.amenities
        )
        db.commit()
    except IntegrityError:
        db.rollback()
        delete_property_image(image_storage_key)
        raise HTTPException(status_code=409, detail="Property could not be created.") from None
    except Exception:
        db.rollback()
        delete_property_image(image_storage_key)
        raise
    db.refresh(property_record)
    return serialize_property(db, property_record)


@app.patch("/api/v1/properties/{property_id}")
def update_property(
    property_id: UUID,
    payload: PropertyUpdateRequest,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    property_record = db.scalar(
        select(Property)
        .where(Property.id == property_id, Property.owner_id == authenticated.owner.id)
        .with_for_update()
    )
    if property_record is None:
        raise HTTPException(status_code=404, detail="Property not found.")
    updates = payload.model_dump(exclude_unset=True)
    if (
        updates.get("status", property_record.status) == "active"
        and authenticated.owner.verification_status != "verified"
    ):
        raise HTTPException(
            status_code=403,
            detail="Owner verification is required to publish a property.",
        )
    if updates.get("status") == "active" and not property_record.image_storage_key:
        raise HTTPException(status_code=422, detail="Add a property photo before publishing this property.")
    amenities = updates.pop("amenities", None)
    curfew = updates.pop("curfew", None)
    gender_policy = updates.pop("gender_policy", None)
    for field, value in updates.items():
        setattr(property_record, field, value)
    if "amenities" in payload.model_fields_set:
        db.execute(
            delete(PropertyAmenity).where(
                PropertyAmenity.property_id == property_record.id,
                PropertyAmenity.owner_id == authenticated.owner.id,
            )
        )
        db.add_all(
            PropertyAmenity(property_id=property_record.id, owner_id=authenticated.owner.id, amenity_key=key)
            for key in amenities or []
        )
    if curfew is not None or gender_policy is not None:
        policy = db.scalar(
            select(PropertyPolicy)
            .where(PropertyPolicy.property_id == property_record.id)
            .with_for_update()
        )
        if policy is None:
            policy = PropertyPolicy(property_id=property_record.id)
            db.add(policy)
        if curfew is not None:
            policy.curfew = curfew
        if gender_policy is not None:
            policy.gender_policy = gender_policy
        db.add(AuditEvent(
            owner_id=authenticated.owner.id,
            actor_user_id=authenticated.user.id,
            action="property_policy_updated",
            entity_type="property_policy",
            entity_id=property_record.id,
        ))
    db.add(AuditEvent(
        owner_id=authenticated.owner.id,
        actor_user_id=authenticated.user.id,
        action="property_updated",
        entity_type="property",
        entity_id=property_record.id,
    ))
    db.commit()
    db.refresh(property_record)
    return serialize_property(db, property_record)


@app.get("/api/v1/properties/{property_id}/rooms")
def list_rooms(
    property_id: UUID,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict[str, list[dict[str, Any]]]:
    property_exists = db.scalar(
        select(Property.id).where(
            Property.id == property_id,
            Property.owner_id == authenticated.owner.id,
        )
    )
    if property_exists is None:
        raise HTTPException(status_code=404, detail="Property not found.")
    rooms = db.scalars(
        select(Room)
        .where(Room.property_id == property_id, Room.owner_id == authenticated.owner.id)
        .order_by(Room.created_at)
    ).all()
    occupied_room_ids = set(
        db.scalars(
            select(RoomAssignment.room_id).where(
                RoomAssignment.owner_id == authenticated.owner.id,
                RoomAssignment.room_id.in_([room.id for room in rooms]),
                RoomAssignment.state == "active",
            )
        ).all()
    ) if rooms else set()
    return {"items": [serialize_room(db, room, room.id in occupied_room_ids) for room in rooms]}


@app.get("/api/v1/rooms/{room_id}/image")
def get_owner_room_image(
    room_id: UUID,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> FileResponse:
    room = db.scalar(select(Room).where(
        Room.id == room_id,
        Room.owner_id == authenticated.owner.id,
    ))
    if room is None:
        raise HTTPException(status_code=404, detail="Room not found.")
    return FileResponse(
        image_path(room.image_storage_key),
        media_type="image/jpeg",
        headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"},
    )


@app.put("/api/v1/rooms/{room_id}/image")
def update_room_image(
    room_id: UUID,
    image: UploadFile = File(...),
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    room = db.scalar(select(Room).where(
        Room.id == room_id,
        Room.owner_id == authenticated.owner.id,
    ).with_for_update())
    if room is None:
        raise HTTPException(status_code=404, detail="Room not found.")
    new_key = save_property_image(image)
    old_key = room.image_storage_key
    room.image_storage_key = new_key
    try:
        db.commit()
    except Exception:
        db.rollback()
        delete_property_image(new_key)
        raise
    delete_property_image(old_key)
    db.refresh(room)
    return serialize_room(db, room)


@app.post("/api/v1/properties/{property_id}/rooms", status_code=201)
def create_room(
    property_id: UUID,
    payload_json: str = Form(alias="payload"),
    image: UploadFile | None = File(default=None),
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    payload = parse_form_payload(payload_json, RoomCreateRequest)
    if not isinstance(payload, RoomCreateRequest):
        raise HTTPException(status_code=422, detail="Room details are invalid.")
    property_exists = db.scalar(
        select(Property.id).where(
            Property.id == property_id,
            Property.owner_id == authenticated.owner.id,
        )
    )
    if property_exists is None:
        raise HTTPException(status_code=404, detail="Property not found.")
    plan = get_owner_plan(db, authenticated.owner.id, lock_subscription=True)
    room_count = db.scalar(
        select(func.count(Room.id)).where(Room.owner_id == authenticated.owner.id)
    ) or 0
    if plan.max_rooms is not None and room_count >= plan.max_rooms:
        raise HTTPException(
            status_code=403,
            detail=f"Your {plan.name} plan allows up to {plan.max_rooms} rooms. Upgrade your plan to add another.",
        )
    image_storage_key = save_property_image(image) if image is not None else None
    try:
        room = Room(
            owner_id=authenticated.owner.id,
            property_id=property_id,
            name=payload.name,
            room_number=payload.room_number,
            bed_count=payload.bed_count,
            room_type="single" if payload.bed_count == 1 else "shared",
            room_style=payload.room_style,
            bathroom_access=payload.bathroom_access,
            monthly_rent=payload.rent_amount,
            availability_status=payload.status,
            image_storage_key=image_storage_key,
        )
        db.add(room)
        db.flush()
        db.add_all(
            RoomAmenity(room_id=room.id, owner_id=authenticated.owner.id, amenity_key=key)
            for key in payload.amenities
        )
        db.commit()
    except IntegrityError:
        db.rollback()
        delete_property_image(image_storage_key)
        raise HTTPException(status_code=409, detail="Room could not be created.") from None
    except Exception:
        db.rollback()
        delete_property_image(image_storage_key)
        raise
    db.refresh(room)
    return serialize_room(db, room)


@app.patch("/api/v1/rooms/{room_id}")
def update_room(
    room_id: UUID,
    payload: RoomUpdateRequest,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    owner_id = authenticated.owner.id
    room = db.scalar(
        select(Room)
        .where(Room.id == room_id, Room.owner_id == owner_id)
        .with_for_update()
    )
    if room is None:
        raise HTTPException(status_code=404, detail="Room not found.")
    updates = payload.model_dump(exclude_unset=True)
    amenities = updates.pop("amenities", None)
    if updates.get("status") == "available":
        active_assignment_id = db.scalar(
            select(RoomAssignment.id).where(
                RoomAssignment.room_id == room.id,
                RoomAssignment.owner_id == owner_id,
                RoomAssignment.state == "active",
            )
        )
        if active_assignment_id is not None:
            raise HTTPException(status_code=409, detail="A room with an active assignment cannot be marked available.")
    for field, value in updates.items():
        attribute = "monthly_rent" if field == "rent_amount" else "availability_status" if field == "status" else field
        setattr(room, attribute, value)
    if room.bed_count is not None:
        room.room_type = "single" if room.bed_count == 1 else "shared"
    if "amenities" in payload.model_fields_set:
        db.execute(
            delete(RoomAmenity).where(
                RoomAmenity.room_id == room.id,
                RoomAmenity.owner_id == owner_id,
            )
        )
        db.add_all(
            RoomAmenity(room_id=room.id, owner_id=owner_id, amenity_key=key)
            for key in amenities or []
        )
    occupied = db.scalar(
        select(RoomAssignment.id).where(
            RoomAssignment.room_id == room.id,
            RoomAssignment.owner_id == owner_id,
            RoomAssignment.state == "active",
        )
    ) is not None
    db.add(AuditEvent(
        owner_id=owner_id,
        actor_user_id=authenticated.user.id,
        action="room_updated",
        entity_type="room",
        entity_id=room.id,
    ))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="A room with this name or number already exists in the property.") from None
    db.refresh(room)
    return serialize_room(db, room, occupied)


@app.delete("/api/v1/rooms/{room_id}", status_code=204)
def delete_room(
    room_id: UUID,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> None:
    room = db.scalar(
        select(Room)
        .where(Room.id == room_id, Room.owner_id == authenticated.owner.id)
        .with_for_update()
    )
    if room is None:
        raise HTTPException(status_code=404, detail="Room not found.")
    assignment_exists = db.scalar(
        select(RoomAssignment.id)
        .where(RoomAssignment.room_id == room.id, RoomAssignment.owner_id == authenticated.owner.id)
        .limit(1)
    ) is not None
    request_exists = db.scalar(
        select(StayRequest.id)
        .where(StayRequest.room_id == room.id, StayRequest.owner_id == authenticated.owner.id)
        .limit(1)
    ) is not None
    if assignment_exists or request_exists:
        raise HTTPException(
            status_code=409,
            detail="This room has assignment or stay-request history. Keep it and mark it for maintenance instead.",
        )
    image_key = room.image_storage_key
    db.add(AuditEvent(
        owner_id=authenticated.owner.id,
        actor_user_id=authenticated.user.id,
        action="room_deleted_without_history",
        entity_type="room",
        entity_id=room.id,
    ))
    db.delete(room)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Room could not be removed because it has linked records.") from None
    delete_property_image(image_key)
