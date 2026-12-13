from __future__ import annotations

from datetime import date, datetime, timezone
from decimal import Decimal
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security import (
    AuthenticatedOwner,
    AuthenticatedRenter,
    get_authenticated_owner,
    get_authenticated_renter,
    utc_now,
)
from app.db.models import (
    AuditEvent,
    Property,
    RentCharge,
    RentReceipt,
    RentReceiptReversal,
    Room,
    RoomAssignment,
    StayRequest,
    Tenant,
)
from app.db.session import get_db
from app.routers.stay_requests import get_request_for_owner, request_payload


router = APIRouter(prefix="/api/v1", tags=["renter tenancy"])


class MoveInConfirm(BaseModel):
    model_config = ConfigDict(extra="forbid")

    start_date: date
    agreed_rent: Annotated[Decimal, Field(gt=0, max_digits=12, decimal_places=2)]
    privacy_notice_communicated: bool

    @model_validator(mode="after")
    def require_notice(self):
        if self.privacy_notice_communicated is not True:
            raise ValueError("Confirm that you communicated the tenant privacy notice.")
        return self


@router.post("/owner/stay-requests/{request_id}/move-in", status_code=201)
def confirm_renter_move_in(
    request_id: UUID,
    payload: MoveInConfirm,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict:
    owner_id = authenticated.owner.id
    request = get_request_for_owner(db, request_id, owner_id, lock=True)
    if request.status != "accepted":
        raise HTTPException(status_code=409, detail="Only an accepted request can be confirmed as a move-in.")
    if request.assignment_id is not None or request.moved_in_at is not None:
        raise HTTPException(status_code=409, detail="Move-in was already confirmed for this request.")
    if payload.start_date > utc_now().date():
        raise HTTPException(status_code=422, detail="Move-in date cannot be in the future.")
    existing_tenant = db.scalar(
        select(Tenant)
        .where(Tenant.owner_id == owner_id, Tenant.renter_user_id == request.renter_user_id)
        .with_for_update()
    )
    previous_assignments = []
    if existing_tenant is not None:
        if existing_tenant.archived_at is not None or existing_tenant.anonymized_at is not None:
            raise HTTPException(status_code=409, detail="This renter's tenant record is archived. Restore it before confirming move-in.")
        previous_assignments = db.scalars(
            select(RoomAssignment)
            .where(
                RoomAssignment.owner_id == owner_id,
                RoomAssignment.tenant_id == existing_tenant.id,
                RoomAssignment.state == "active",
            )
            .with_for_update()
        ).all()
        if len(previous_assignments) > 1:
            raise HTTPException(status_code=409, detail="This renter has multiple active assignments. Resolve those records before confirming move-in.")
        if previous_assignments and (
            previous_assignments[0].room_id == request.room_id
            or payload.start_date < previous_assignments[0].start_date
        ):
            raise HTTPException(status_code=409, detail="Choose a different room and a move-in date on or after the current assignment start.")
    room = db.scalar(
        select(Room).where(Room.id == request.room_id, Room.owner_id == owner_id).with_for_update()
    )
    if room is None or room.availability_status != "reserved":
        raise HTTPException(status_code=409, detail="The reserved room is no longer available for move-in.")

    now = datetime.now(timezone.utc)
    tenant = existing_tenant
    if tenant is None:
        tenant = Tenant(
            owner_id=owner_id,
            renter_user_id=request.renter_user_id,
            full_name=request.renter_name,
            phone_number=request.renter_phone,
            privacy_notice_acknowledged_at=now,
        )
        db.add(tenant)
        db.flush()
    if previous_assignments:
        previous = previous_assignments[0]
        previous.state = "ended"
        previous.end_date = payload.start_date
        previous.presence_status = "unknown"
    assignment = RoomAssignment(
        owner_id=owner_id,
        room_id=room.id,
        tenant_id=tenant.id,
        start_date=payload.start_date,
        agreed_rent=payload.agreed_rent,
        state="active",
    )
    db.add(assignment)
    db.flush()
    if previous_assignments:
        db.add(AuditEvent(
            owner_id=owner_id,
            actor_user_id=authenticated.user.id,
            action="room_assignment_transferred_from_renter_request",
            entity_type="room_assignment",
            entity_id=previous_assignments[0].id,
        ))
    request.assignment_id = assignment.id
    request.moved_in_at = now
    db.add(AuditEvent(
        owner_id=owner_id,
        actor_user_id=authenticated.user.id,
        action="room_assignment_started_by_renter_request",
        entity_type="room_assignment",
        entity_id=assignment.id,
    ))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="The renter or room already has an active assignment.") from None
    db.refresh(request)
    return request_payload(db, request)


def renter_charge_payload(db: Session, charge: RentCharge) -> dict:
    receipts = db.scalars(
        select(RentReceipt)
        .where(RentReceipt.charge_id == charge.id, RentReceipt.owner_id == charge.owner_id)
        .order_by(RentReceipt.received_at, RentReceipt.created_at)
    ).all()
    receipt_items = []
    applied_total = Decimal("0.00")
    for receipt in receipts:
        reversals = db.scalars(
            select(RentReceiptReversal)
            .where(RentReceiptReversal.receipt_id == receipt.id, RentReceiptReversal.owner_id == charge.owner_id)
            .order_by(RentReceiptReversal.reversed_at, RentReceiptReversal.created_at)
        ).all()
        reversed = sum((item.amount for item in reversals), Decimal("0.00"))
        applied_total += receipt.amount - reversed
        receipt_items.append({
            "amount": f"{receipt.amount:.2f}",
            "received_date": receipt.received_at.date().isoformat(),
            "remaining_applied_amount": f"{receipt.amount - reversed:.2f}",
            "reversals": [
                {"amount": f"{item.amount:.2f}", "reason": item.reason, "reversed_at": item.reversed_at.isoformat()}
                for item in reversals
            ],
        })
    paid_amount = min(charge.amount, max(Decimal("0.00"), applied_total)) if charge.state == "open" else Decimal("0.00")
    return {
        "period": charge.period,
        "due_date": charge.due_date.isoformat(),
        "amount": f"{charge.amount:.2f}",
        "paid_amount": f"{paid_amount:.2f}",
        "outstanding_balance": f"{max(Decimal('0.00'), charge.amount - paid_amount):.2f}" if charge.state == "open" else "0.00",
        "status": charge.state,
        "void_reason": charge.void_reason,
        "receipts": receipt_items,
    }


@router.get("/renter/tenancy")
def get_renter_tenancies(
    authenticated: AuthenticatedRenter = Depends(get_authenticated_renter),
    db: Session = Depends(get_db),
) -> dict[str, list[dict]]:
    records = db.execute(
        select(Tenant, RoomAssignment, Room, Property)
        .join(RoomAssignment, (RoomAssignment.tenant_id == Tenant.id) & (RoomAssignment.owner_id == Tenant.owner_id))
        .join(Room, (Room.id == RoomAssignment.room_id) & (Room.owner_id == RoomAssignment.owner_id))
        .join(Property, (Property.id == Room.property_id) & (Property.owner_id == Room.owner_id))
        .where(
            Tenant.renter_user_id == authenticated.user.id,
            Tenant.archived_at.is_(None),
            Tenant.anonymized_at.is_(None),
            RoomAssignment.state == "active",
        )
        .order_by(RoomAssignment.start_date.desc())
    ).all()
    items = []
    for tenant, assignment, room, property_record in records:
        charges = db.scalars(
            select(RentCharge)
            .where(RentCharge.assignment_id == assignment.id, RentCharge.owner_id == assignment.owner_id)
            .order_by(RentCharge.period.desc(), RentCharge.created_at.desc())
        ).all()
        items.append({
            "assignment_id": str(assignment.id),
            "property_name": property_record.name,
            "room_name": room.name,
            "room_number": room.room_number,
            "start_date": assignment.start_date.isoformat(),
            "agreed_rent": f"{assignment.agreed_rent:.2f}",
            "presence_status": assignment.presence_status,
            "presence_notice_acknowledged": tenant.renter_presence_notice_acknowledged_at is not None,
            "charges": [renter_charge_payload(db, charge) for charge in charges],
        })
    return {"items": items}


class RenterPresenceUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    presence_status: Annotated[str, Field(pattern="^(at_property|away|at_home)$")]
    acknowledge_presence_notice: bool

    @model_validator(mode="after")
    def require_acknowledgment(self):
        if self.acknowledge_presence_notice is not True:
            raise ValueError("Acknowledge the presence notice before saving your presence.")
        return self


@router.patch("/renter/assignments/{assignment_id}/presence")
def update_renter_presence(
    assignment_id: UUID,
    payload: RenterPresenceUpdate,
    authenticated: AuthenticatedRenter = Depends(get_authenticated_renter),
    db: Session = Depends(get_db),
) -> dict:
    assignment = db.scalar(
        select(RoomAssignment)
        .join(Tenant, (Tenant.id == RoomAssignment.tenant_id) & (Tenant.owner_id == RoomAssignment.owner_id))
        .where(
            RoomAssignment.id == assignment_id,
            RoomAssignment.state == "active",
            Tenant.renter_user_id == authenticated.user.id,
            Tenant.archived_at.is_(None),
            Tenant.anonymized_at.is_(None),
        )
        .with_for_update()
    )
    if assignment is None:
        raise HTTPException(status_code=404, detail="Active tenancy not found.")
    tenant = db.scalar(
        select(Tenant).where(Tenant.id == assignment.tenant_id, Tenant.owner_id == assignment.owner_id).with_for_update()
    )
    tenant.renter_presence_notice_acknowledged_at = tenant.renter_presence_notice_acknowledged_at or datetime.now(timezone.utc)
    assignment.presence_status = payload.presence_status
    db.commit()
    return {"presence_status": assignment.presence_status}
