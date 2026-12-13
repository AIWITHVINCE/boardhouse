from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security import (
    AuthenticatedOwner,
    AuthenticatedRenter,
    get_authenticated_owner,
    get_authenticated_renter,
)
from app.db.models import Property, Room, StayRequest
from app.db.session import get_db


router = APIRouter(prefix="/api/v1", tags=["stay requests"])


class StayRequestCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    property_id: UUID
    room_id: UUID
    renter_name: Annotated[str, Field(min_length=1, max_length=200)]
    renter_phone: Annotated[str, Field(min_length=8, max_length=16)]
    message: Annotated[str | None, Field(max_length=2000)] = None

    @field_validator("renter_name")
    @classmethod
    def normalize_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned or any(ord(char) < 32 or 127 <= ord(char) <= 159 for char in cleaned):
            raise ValueError("Enter a valid renter name.")
        return cleaned

    @field_validator("renter_phone")
    @classmethod
    def normalize_phone(cls, value: str) -> str:
        cleaned = value.strip()
        if not re.fullmatch(r"\+[1-9][0-9]{1,14}", cleaned):
            raise ValueError("Enter a phone number in international E.164 format.")
        return cleaned

    @field_validator("message")
    @classmethod
    def normalize_message(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class StayRequestDecision(BaseModel):
    model_config = ConfigDict(extra="forbid")

    owner_response: Annotated[str | None, Field(max_length=2000)] = None

    @field_validator("owner_response")
    @classmethod
    def normalize_response(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


def request_payload(db: Session, request: StayRequest) -> dict:
    property_record = db.get(Property, request.property_id)
    room = db.get(Room, request.room_id)
    return {
        "id": str(request.id),
        "property_id": str(request.property_id),
        "property_name": property_record.name if property_record else "",
        "room_id": str(request.room_id),
        "room_name": room.name if room else "",
        "property_id": str(request.property_id),
        "monthly_rent": str(room.monthly_rent) if room else "0.00",
        "renter_user_id": str(request.renter_user_id),
        "renter_name": request.renter_name,
        "renter_phone": request.renter_phone,
        "message": request.message,
        "status": request.status,
        "owner_response": request.owner_response,
        "created_at": request.created_at.isoformat(),
        "updated_at": request.updated_at.isoformat(),
        "moved_in_at": request.moved_in_at.isoformat() if request.moved_in_at else None,
        "assignment_id": str(request.assignment_id) if request.assignment_id else None,
    }


def get_request_for_renter(db: Session, request_id: UUID, user_id: UUID, *, lock: bool = False) -> StayRequest:
    statement = select(StayRequest).where(
        StayRequest.id == request_id,
        StayRequest.renter_user_id == user_id,
    )
    if lock:
        statement = statement.with_for_update()
    request = db.scalar(statement)
    if request is None:
        raise HTTPException(status_code=404, detail="Stay request not found.")
    return request


def get_request_for_owner(db: Session, request_id: UUID, owner_id: UUID, *, lock: bool = False) -> StayRequest:
    statement = select(StayRequest).where(
        StayRequest.id == request_id,
        StayRequest.owner_id == owner_id,
    )
    if lock:
        statement = statement.with_for_update()
    request = db.scalar(statement)
    if request is None:
        raise HTTPException(status_code=404, detail="Stay request not found.")
    return request


@router.post("/public/stay-requests", status_code=201)
def create_stay_request(
    payload: StayRequestCreate,
    authenticated: AuthenticatedRenter = Depends(get_authenticated_renter),
    db: Session = Depends(get_db),
) -> dict:
    property_record, room = db.execute(
        select(Property, Room)
        .join(Room, (Room.property_id == Property.id) & (Room.owner_id == Property.owner_id))
        .where(
            Property.id == payload.property_id,
            Room.id == payload.room_id,
            Property.status == "active",
            Room.availability_status == "available",
        )
    ).one_or_none() or (None, None)
    if property_record is None or room is None:
        raise HTTPException(status_code=409, detail="That room is no longer available.")

    request = StayRequest(
        renter_user_id=authenticated.user.id,
        owner_id=property_record.owner_id,
        property_id=property_record.id,
        room_id=room.id,
        renter_name=payload.renter_name,
        renter_phone=payload.renter_phone,
        message=payload.message,
    )
    db.add(request)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="You already have an active request for this room.") from None
    db.refresh(request)
    return request_payload(db, request)


@router.get("/renter/stay-requests")
def list_renter_stay_requests(
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    authenticated: AuthenticatedRenter = Depends(get_authenticated_renter),
    db: Session = Depends(get_db),
) -> dict[str, list[dict]]:
    requests = db.scalars(
        select(StayRequest)
        .where(StayRequest.renter_user_id == authenticated.user.id)
        .order_by(StayRequest.created_at.desc())
        .limit(limit)
    ).all()
    return {"items": [request_payload(db, item) for item in requests]}


@router.post("/renter/stay-requests/{request_id}/cancel")
def cancel_renter_stay_request(
    request_id: UUID,
    authenticated: AuthenticatedRenter = Depends(get_authenticated_renter),
    db: Session = Depends(get_db),
) -> dict:
    request = get_request_for_renter(db, request_id, authenticated.user.id, lock=True)
    if request.status != "pending":
        raise HTTPException(status_code=409, detail="Only pending requests can be cancelled.")
    request.status = "cancelled"
    db.commit()
    db.refresh(request)
    return request_payload(db, request)


@router.get("/owner/stay-requests")
def list_owner_stay_requests(
    status: Annotated[str | None, Query(pattern="^(pending|accepted|declined|cancelled)$")] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict[str, list[dict]]:
    statement = select(StayRequest).where(StayRequest.owner_id == authenticated.owner.id)
    if status:
        statement = statement.where(StayRequest.status == status)
    requests = db.scalars(statement.order_by(StayRequest.created_at.desc()).limit(limit)).all()
    return {"items": [request_payload(db, item) for item in requests]}


def decide_owner_request(
    request_id: UUID,
    decision: str,
    payload: StayRequestDecision,
    authenticated: AuthenticatedOwner,
    db: Session,
) -> dict:
    request = get_request_for_owner(db, request_id, authenticated.owner.id, lock=True)
    if request.status != "pending":
        raise HTTPException(status_code=409, detail="Only pending requests can be decided.")
    if decision == "accepted":
        room = db.scalar(select(Room).where(Room.id == request.room_id, Room.owner_id == authenticated.owner.id).with_for_update())
        if room is None or room.availability_status != "available":
            raise HTTPException(status_code=409, detail="That room is no longer available.")
        room.availability_status = "reserved"
    request.status = decision
    request.owner_response = payload.owner_response
    db.commit()
    db.refresh(request)
    return request_payload(db, request)


@router.post("/owner/stay-requests/{request_id}/accept")
def accept_stay_request(
    request_id: UUID,
    payload: StayRequestDecision,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict:
    return decide_owner_request(request_id, "accepted", payload, authenticated, db)


@router.post("/owner/stay-requests/{request_id}/decline")
def decline_stay_request(
    request_id: UUID,
    payload: StayRequestDecision,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict:
    return decide_owner_request(request_id, "declined", payload, authenticated, db)
