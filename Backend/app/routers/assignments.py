from __future__ import annotations

from datetime import date
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security import AuthenticatedOwner, get_authenticated_owner, utc_now
from app.db.models import AuditEvent, Room, RoomAssignment, Tenant
from app.db.session import get_db


router = APIRouter(prefix="/api/v1", tags=["room assignments"])


class AssignmentStart(BaseModel):
    model_config = ConfigDict(extra="forbid")

    tenant_id: UUID
    start_date: date
    agreed_rent: Annotated[Decimal, Field(gt=0, max_digits=12, decimal_places=2)]


class AssignmentTransfer(BaseModel):
    model_config = ConfigDict(extra="forbid")

    new_room_id: UUID
    effective_date: date
    agreed_rent: Annotated[Decimal, Field(gt=0, max_digits=12, decimal_places=2)]


class AssignmentEnd(BaseModel):
    model_config = ConfigDict(extra="forbid")

    end_date: date


class AssignmentPresenceUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    presence_status: Literal["unknown", "at_property", "away", "at_home"]


def add_assignment_audit(
    db: Session,
    authenticated: AuthenticatedOwner,
    action: str,
    assignment_id: UUID,
) -> None:
    db.add(
        AuditEvent(
            owner_id=authenticated.owner.id,
            actor_user_id=authenticated.user.id,
            action=action,
            entity_type="room_assignment",
            entity_id=assignment_id,
        )
    )


def assignment_payload(db: Session, assignment: RoomAssignment) -> dict:
    tenant = db.scalar(
        select(Tenant).where(
            Tenant.id == assignment.tenant_id,
            Tenant.owner_id == assignment.owner_id,
        )
    )
    room = db.scalar(
        select(Room).where(
            Room.id == assignment.room_id,
            Room.owner_id == assignment.owner_id,
        )
    )
    return {
        "id": str(assignment.id),
        "tenant_id": str(assignment.tenant_id),
        "tenant_name": tenant.full_name if tenant else "Former tenant",
        "room_id": str(assignment.room_id),
        "room_name": room.name if room else None,
        "room_number": room.room_number if room else None,
        "property_id": str(room.property_id) if room else None,
        "start_date": assignment.start_date.isoformat(),
        "end_date": assignment.end_date.isoformat() if assignment.end_date else None,
        "agreed_rent": f"{assignment.agreed_rent:.2f}",
        "state": assignment.state,
        "presence_status": assignment.presence_status,
        "created_at": assignment.created_at.isoformat(),
    }


def owned_room_for_update(db: Session, room_id: UUID, owner_id: UUID) -> Room:
    room = db.scalar(
        select(Room)
        .where(Room.id == room_id, Room.owner_id == owner_id)
        .with_for_update()
    )
    if room is None:
        raise HTTPException(status_code=404, detail="Room not found.")
    return room


def validate_room_available(db: Session, room: Room, owner_id: UUID) -> None:
    if room.availability_status == "maintenance":
        raise HTTPException(status_code=409, detail="A room under maintenance cannot be assigned.")
    active = db.scalar(
        select(RoomAssignment.id).where(
            RoomAssignment.room_id == room.id,
            RoomAssignment.owner_id == owner_id,
            RoomAssignment.state == "active",
        )
    )
    if active is not None:
        raise HTTPException(status_code=409, detail="The room already has an active assignment.")


def owned_assignable_tenant(db: Session, tenant_id: UUID, owner_id: UUID) -> Tenant:
    tenant = db.scalar(
        select(Tenant)
        .where(Tenant.id == tenant_id, Tenant.owner_id == owner_id)
        .with_for_update()
    )
    if tenant is None:
        raise HTTPException(status_code=404, detail="Tenant not found.")
    if tenant.archived_at is not None or tenant.anonymized_at is not None:
        raise HTTPException(status_code=409, detail="An archived tenant cannot be assigned.")
    if tenant.privacy_notice_acknowledged_at is None:
        raise HTTPException(status_code=409, detail="Tenant privacy notice acknowledgment is required.")
    return tenant


@router.get("/assignments")
def list_assignments(
    state: Literal["active", "ended"] | None = None,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict[str, list[dict]]:
    statement = select(RoomAssignment).where(RoomAssignment.owner_id == authenticated.owner.id)
    if state is not None:
        statement = statement.where(RoomAssignment.state == state)
    assignments = db.scalars(statement.order_by(RoomAssignment.start_date.desc())).all()
    return {"items": [assignment_payload(db, item) for item in assignments]}


@router.patch("/assignments/{assignment_id}/presence")
def update_assignment_presence(
    assignment_id: UUID,
    payload: AssignmentPresenceUpdate,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict:
    assignment = db.scalar(
        select(RoomAssignment)
        .where(
            RoomAssignment.id == assignment_id,
            RoomAssignment.owner_id == authenticated.owner.id,
        )
        .with_for_update()
    )
    if assignment is None:
        raise HTTPException(status_code=404, detail="Assignment not found.")
    if assignment.state != "active":
        raise HTTPException(status_code=409, detail="Presence can only be updated for an active room assignment.")
    assignment.presence_status = payload.presence_status
    db.commit()
    db.refresh(assignment)
    return assignment_payload(db, assignment)


@router.post("/rooms/{room_id}/assignments", status_code=201)
def start_assignment(
    room_id: UUID,
    payload: AssignmentStart,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict:
    owner_id = authenticated.owner.id
    room = owned_room_for_update(db, room_id, owner_id)
    validate_room_available(db, room, owner_id)
    owned_assignable_tenant(db, payload.tenant_id, owner_id)
    if payload.start_date > utc_now().date():
        raise HTTPException(status_code=422, detail="A room assignment cannot start in the future.")

    assignment = RoomAssignment(
        owner_id=owner_id,
        room_id=room.id,
        tenant_id=payload.tenant_id,
        start_date=payload.start_date,
        agreed_rent=payload.agreed_rent,
        state="active",
    )
    db.add(assignment)
    db.flush()
    add_assignment_audit(db, authenticated, "room_assignment_started", assignment.id)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="The room already has an active assignment.") from None
    db.refresh(assignment)
    return assignment_payload(db, assignment)


@router.post("/assignments/{assignment_id}/transfer", status_code=201)
def transfer_assignment(
    assignment_id: UUID,
    payload: AssignmentTransfer,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict:
    owner_id = authenticated.owner.id
    previous = db.scalar(
        select(RoomAssignment)
        .where(
            RoomAssignment.id == assignment_id,
            RoomAssignment.owner_id == owner_id,
        )
        .with_for_update()
    )
    if previous is None:
        raise HTTPException(status_code=404, detail="Assignment not found.")
    if previous.state != "active":
        raise HTTPException(status_code=409, detail="Only an active assignment can be transferred.")
    if payload.new_room_id == previous.room_id:
        raise HTTPException(status_code=422, detail="Choose a different room for the transfer.")
    if payload.effective_date < previous.start_date or payload.effective_date > utc_now().date():
        raise HTTPException(status_code=422, detail="Transfer date must be between the assignment start and today.")

    room = owned_room_for_update(db, payload.new_room_id, owner_id)
    validate_room_available(db, room, owner_id)
    tenant = owned_assignable_tenant(db, previous.tenant_id, owner_id)
    previous.state = "ended"
    previous.end_date = payload.effective_date
    previous.presence_status = "unknown"
    replacement = RoomAssignment(
        owner_id=owner_id,
        room_id=room.id,
        tenant_id=tenant.id,
        start_date=payload.effective_date,
        agreed_rent=payload.agreed_rent,
        state="active",
    )
    db.add(replacement)
    db.flush()
    add_assignment_audit(db, authenticated, "room_assignment_transferred", previous.id)
    add_assignment_audit(db, authenticated, "room_assignment_started_by_transfer", replacement.id)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="The destination room already has an active assignment.") from None
    db.refresh(replacement)
    return assignment_payload(db, replacement)


@router.post("/assignments/{assignment_id}/end")
def end_assignment(
    assignment_id: UUID,
    payload: AssignmentEnd,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict:
    assignment = db.scalar(
        select(RoomAssignment)
        .where(
            RoomAssignment.id == assignment_id,
            RoomAssignment.owner_id == authenticated.owner.id,
        )
        .with_for_update()
    )
    if assignment is None:
        raise HTTPException(status_code=404, detail="Assignment not found.")
    if assignment.state != "active":
        raise HTTPException(status_code=409, detail="The assignment has already ended.")
    if payload.end_date < assignment.start_date or payload.end_date > utc_now().date():
        raise HTTPException(status_code=422, detail="End date must be between the assignment start and today.")
    assignment.state = "ended"
    assignment.end_date = payload.end_date
    assignment.presence_status = "unknown"
    add_assignment_audit(db, authenticated, "room_assignment_ended", assignment.id)
    db.commit()
    db.refresh(assignment)
    return assignment_payload(db, assignment)
