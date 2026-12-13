from __future__ import annotations

from datetime import date, datetime, time, timezone
from decimal import Decimal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security import AuthenticatedOwner, get_authenticated_owner, utc_now
from app.core.money import Money
from app.core.plan_access import get_owner_plan, owner_local_period
from app.db.models import (
    AuditEvent,
    RentCharge,
    RentReceipt,
    RentReceiptReversal,
    RoomAssignment,
)
from app.db.session import get_db


router = APIRouter(prefix="/api/v1", tags=["rent"])


class ChargeCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    period: str = Field(pattern=r"^[0-9]{4}-(0[1-9]|1[0-2])$")
    due_date: date
    amount: Money

    @field_validator("period")
    @classmethod
    def validate_calendar_month(cls, value: str) -> str:
        try:
            date.fromisoformat(f"{value}-01")
        except ValueError as error:
            raise ValueError("Enter a valid rental month in YYYY-MM format.") from error
        return value


class ChargeVoid(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reason: str = Field(min_length=1, max_length=1000)

    @field_validator("reason")
    @classmethod
    def nonblank_reason(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("A reason is required.")
        return cleaned


class ReceiptCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    amount: Money
    received_date: date


class ReceiptReversalCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    amount: Money
    reason: str = Field(min_length=1, max_length=1000)

    @field_validator("reason")
    @classmethod
    def nonblank_reason(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("A reason is required.")
        return cleaned


def add_audit(
    db: Session,
    authenticated: AuthenticatedOwner,
    action: str,
    entity_type: str,
    entity_id: UUID,
    reason: str | None = None,
) -> None:
    db.add(
        AuditEvent(
            owner_id=authenticated.owner.id,
            actor_user_id=authenticated.user.id,
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            reason=reason,
        )
    )


def owned_charge(
    db: Session, charge_id: UUID, owner_id: UUID, *, lock: bool = False
) -> RentCharge:
    statement = select(RentCharge).where(
        RentCharge.id == charge_id, RentCharge.owner_id == owner_id
    )
    if lock:
        statement = statement.with_for_update()
    charge = db.scalar(statement)
    if charge is None:
        raise HTTPException(status_code=404, detail="Rent charge not found.")
    return charge


def totals_for_charge(db: Session, charge_id: UUID, owner_id: UUID) -> tuple[Decimal, Decimal]:
    receipt_total = db.scalar(
        select(func.coalesce(func.sum(RentReceipt.amount), 0)).where(
            RentReceipt.charge_id == charge_id,
            RentReceipt.owner_id == owner_id,
        )
    )
    reversal_total = db.scalar(
        select(func.coalesce(func.sum(RentReceiptReversal.amount), 0)).where(
            RentReceiptReversal.owner_id == owner_id,
            RentReceiptReversal.receipt_id.in_(
                select(RentReceipt.id).where(
                    RentReceipt.charge_id == charge_id,
                    RentReceipt.owner_id == owner_id,
                )
            ),
        )
    )
    receipts = Decimal(receipt_total or 0)
    reversals = Decimal(reversal_total or 0)
    return receipts, reversals


def charge_payload(
    db: Session,
    charge: RentCharge,
    as_of: date | None = None,
    *,
    include_overdue: bool = True,
) -> dict:
    receipts, reversals = totals_for_charge(db, charge.id, charge.owner_id)
    applied = receipts - reversals
    balance = min(charge.amount, max(Decimal("0.00"), charge.amount - applied)) if charge.state == "open" else Decimal("0.00")
    today = as_of or utc_now().date()
    return {
        "id": str(charge.id),
        "assignment_id": str(charge.assignment_id),
        "period": charge.period,
        "due_date": charge.due_date.isoformat(),
        "amount": f"{charge.amount:.2f}",
        "paid_amount": f"{max(Decimal('0.00'), applied):.2f}" if charge.state == "open" else "0.00",
        "outstanding_balance": f"{balance:.2f}",
        "status": charge.state,
        "is_overdue": include_overdue and charge.state == "open" and balance > 0 and charge.due_date < today,
        "void_reason": charge.void_reason,
        "voided_at": charge.voided_at.isoformat() if charge.voided_at else None,
        "predecessor_charge_id": str(charge.predecessor_charge_id) if charge.predecessor_charge_id else None,
        "replacement_charge_id": str(charge.replacement_charge_id) if charge.replacement_charge_id else None,
        "created_at": charge.created_at.isoformat(),
    }


def receipt_payload(db: Session, receipt: RentReceipt) -> dict:
    reversals = db.scalars(
        select(RentReceiptReversal)
        .where(
            RentReceiptReversal.receipt_id == receipt.id,
            RentReceiptReversal.owner_id == receipt.owner_id,
        )
        .order_by(RentReceiptReversal.reversed_at, RentReceiptReversal.created_at)
    ).all()
    reversed_amount = sum((reversal.amount for reversal in reversals), Decimal("0.00"))
    return {
        "id": str(receipt.id),
        "charge_id": str(receipt.charge_id),
        "amount": f"{receipt.amount:.2f}",
        "reversed_amount": f"{reversed_amount:.2f}",
        "remaining_applied_amount": f"{receipt.amount - reversed_amount:.2f}",
        "received_date": receipt.received_at.date().isoformat(),
        "recorded_at": receipt.created_at.isoformat(),
        "source": "manual",
        "payment_status": "owner-recorded; not electronically verified",
        "reversals": [
            {
                "id": str(reversal.id),
                "amount": f"{reversal.amount:.2f}",
                "reason": reversal.reason,
                "reversed_at": reversal.reversed_at.isoformat(),
            }
            for reversal in reversals
        ],
    }


def _commit_or_conflict(db: Session, message: str) -> None:
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail=message) from None


@router.get("/assignments/{assignment_id}/rent-charges")
def list_assignment_charges(
    assignment_id: UUID,
    as_of: date | None = None,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict:
    owner_id = authenticated.owner.id
    assignment_exists = db.scalar(
        select(RoomAssignment.id).where(
            RoomAssignment.id == assignment_id,
            RoomAssignment.owner_id == owner_id,
        )
    )
    if assignment_exists is None:
        raise HTTPException(status_code=404, detail="Room assignment not found.")
    statement = select(RentCharge).where(RentCharge.assignment_id == assignment_id, RentCharge.owner_id == owner_id)
    plan = get_owner_plan(db, owner_id)
    if plan.code == "free":
        statement = statement.where(RentCharge.period == owner_local_period())
    charges = db.scalars(
        statement
        .order_by(RentCharge.period.desc(), RentCharge.created_at.desc())
    ).all()
    return {"items": [charge_payload(db, charge, as_of, include_overdue=plan.code != "free") for charge in charges]}


@router.get("/rent-charges")
def list_charges(
    period: str | None = Query(default=None, pattern=r"^[0-9]{4}-(0[1-9]|1[0-2])$"),
    assignment_id: UUID | None = None,
    as_of: date | None = None,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict:
    owner_id = authenticated.owner.id
    statement = select(RentCharge).where(RentCharge.owner_id == owner_id)
    plan = get_owner_plan(db, owner_id)
    if plan.code == "free":
        current_period = owner_local_period()
        if period is not None and period != current_period:
            raise HTTPException(status_code=403, detail="Full rent payment history is available on the Pro plan.")
        period = current_period
    if period is not None:
        statement = statement.where(RentCharge.period == period)
    if assignment_id is not None:
        statement = statement.where(RentCharge.assignment_id == assignment_id)
    charges = db.scalars(statement.order_by(RentCharge.due_date, RentCharge.period)).all()
    return {"items": [charge_payload(db, charge, as_of, include_overdue=plan.code != "free") for charge in charges]}


@router.post("/assignments/{assignment_id}/rent-charges", status_code=201)
def create_charge(
    assignment_id: UUID,
    payload: ChargeCreate,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict:
    owner_id = authenticated.owner.id
    assignment = db.scalar(
        select(RoomAssignment)
        .where(RoomAssignment.id == assignment_id, RoomAssignment.owner_id == owner_id)
        .with_for_update()
    )
    if assignment is None:
        raise HTTPException(status_code=404, detail="Room assignment not found.")
    plan = get_owner_plan(db, owner_id)
    if plan.code == "free" and payload.period != owner_local_period():
        raise HTTPException(status_code=403, detail="Free plan rent tracking is limited to the current month.")
    duplicate = db.scalar(
        select(RentCharge.id).where(
            RentCharge.assignment_id == assignment_id,
            RentCharge.owner_id == owner_id,
            RentCharge.period == payload.period,
            RentCharge.state != "void",
        )
    )
    if duplicate is not None:
        raise HTTPException(status_code=409, detail="A non-void charge already exists for this rental period.")

    predecessor = db.scalar(
        select(RentCharge)
        .where(
            RentCharge.assignment_id == assignment_id,
            RentCharge.owner_id == owner_id,
            RentCharge.period == payload.period,
            RentCharge.state == "void",
            RentCharge.replacement_charge_id.is_(None),
        )
        .order_by(RentCharge.voided_at.desc())
        .with_for_update()
    )
    charge = RentCharge(
        assignment_id=assignment_id,
        owner_id=owner_id,
        period=payload.period,
        due_date=payload.due_date,
        amount=payload.amount,
        state="open",
        predecessor_charge_id=predecessor.id if predecessor else None,
        created_by_user_id=authenticated.user.id,
    )
    db.add(charge)
    db.flush()
    if predecessor is not None:
        predecessor.replacement_charge_id = charge.id
    add_audit(db, authenticated, "rent_charge_created", "rent_charge", charge.id)
    _commit_or_conflict(db, "A non-void charge already exists for this rental period.")
    db.refresh(charge)
    return charge_payload(db, charge, include_overdue=plan.code != "free")


@router.get("/rent-charges/{charge_id}")
def get_charge(
    charge_id: UUID,
    as_of: date | None = None,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict:
    charge = owned_charge(db, charge_id, authenticated.owner.id)
    plan = get_owner_plan(db, authenticated.owner.id)
    if plan.code == "free" and charge.period != owner_local_period():
        raise HTTPException(status_code=403, detail="Full rent payment history is available on the Pro plan.")
    return charge_payload(db, charge, as_of, include_overdue=plan.code != "free")


@router.post("/rent-charges/{charge_id}/void")
def void_charge(
    charge_id: UUID,
    payload: ChargeVoid,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict:
    charge = owned_charge(db, charge_id, authenticated.owner.id, lock=True)
    plan = get_owner_plan(db, authenticated.owner.id)
    if plan.code == "free" and charge.period != owner_local_period():
        raise HTTPException(status_code=403, detail="Full rent payment history is available on the Pro plan.")
    if charge.state == "void":
        raise HTTPException(status_code=409, detail="The rent charge is already void.")
    receipts, reversals = totals_for_charge(db, charge.id, charge.owner_id)
    if receipts - reversals > 0:
        raise HTTPException(status_code=409, detail="Reverse all applied receipts before voiding this charge.")
    charge.state = "void"
    charge.void_reason = payload.reason
    charge.voided_at = utc_now()
    add_audit(db, authenticated, "rent_charge_voided", "rent_charge", charge.id, payload.reason)
    db.commit()
    db.refresh(charge)
    return charge_payload(db, charge, include_overdue=plan.code != "free")


@router.get("/rent-charges/{charge_id}/receipts")
def list_receipts(
    charge_id: UUID,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict:
    charge = owned_charge(db, charge_id, authenticated.owner.id)
    plan = get_owner_plan(db, authenticated.owner.id)
    if plan.code == "free" and charge.period != owner_local_period():
        raise HTTPException(status_code=403, detail="Full rent payment history is available on the Pro plan.")
    receipts = db.scalars(
        select(RentReceipt)
        .where(RentReceipt.charge_id == charge.id, RentReceipt.owner_id == authenticated.owner.id)
        .order_by(RentReceipt.received_at, RentReceipt.created_at)
    ).all()
    return {"items": [receipt_payload(db, receipt) for receipt in receipts]}


@router.post("/rent-charges/{charge_id}/receipts", status_code=201)
def create_receipt(
    charge_id: UUID,
    payload: ReceiptCreate,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict:
    charge = owned_charge(db, charge_id, authenticated.owner.id, lock=True)
    plan = get_owner_plan(db, authenticated.owner.id)
    if plan.code == "free" and (
        charge.period != owner_local_period()
        or payload.received_date.strftime("%Y-%m") != owner_local_period()
    ):
        raise HTTPException(status_code=403, detail="Free plan rent tracking is limited to the current month.")
    if charge.state != "open":
        raise HTTPException(status_code=409, detail="Receipts cannot be applied to a void charge.")
    receipts, reversals = totals_for_charge(db, charge.id, charge.owner_id)
    remaining = charge.amount - (receipts - reversals)
    if payload.amount > remaining:
        raise HTTPException(status_code=409, detail="Receipt exceeds the remaining charge balance.")
    receipt = RentReceipt(
        charge_id=charge.id,
        owner_id=charge.owner_id,
        amount=payload.amount,
        received_at=datetime.combine(payload.received_date, time.min, tzinfo=timezone.utc),
        recorded_by_user_id=authenticated.user.id,
        source="manual",
    )
    db.add(receipt)
    db.flush()
    add_audit(db, authenticated, "manual_rent_receipt_recorded", "rent_receipt", receipt.id)
    db.commit()
    db.refresh(receipt)
    return receipt_payload(db, receipt)


@router.post("/rent-receipts/{receipt_id}/reversals", status_code=201)
def reverse_receipt(
    receipt_id: UUID,
    payload: ReceiptReversalCreate,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict:
    owner_id = authenticated.owner.id
    receipt_ref = db.scalar(
        select(RentReceipt).where(
            RentReceipt.id == receipt_id,
            RentReceipt.owner_id == owner_id,
        )
    )
    if receipt_ref is None:
        raise HTTPException(status_code=404, detail="Rent receipt not found.")
    charge_period = db.scalar(
        select(RentCharge.period).where(
            RentCharge.id == receipt_ref.charge_id,
            RentCharge.owner_id == owner_id,
        )
    )
    plan = get_owner_plan(db, owner_id)
    if plan.code == "free" and charge_period != owner_local_period():
        raise HTTPException(status_code=403, detail="Full rent payment history is available on the Pro plan.")
    # Lock the charge to serialize all balance mutations, then lock the receipt
    # and calculate cumulative reversals in the same transaction.
    charge = owned_charge(db, receipt_ref.charge_id, owner_id, lock=True)
    receipt = db.scalar(
        select(RentReceipt)
        .where(RentReceipt.id == receipt_id, RentReceipt.owner_id == owner_id)
        .with_for_update()
    )
    reversed_total = db.scalar(
        select(func.coalesce(func.sum(RentReceiptReversal.amount), 0)).where(
            RentReceiptReversal.receipt_id == receipt.id,
            RentReceiptReversal.owner_id == owner_id,
        )
    )
    remaining = receipt.amount - Decimal(reversed_total or 0)
    if payload.amount > remaining:
        raise HTTPException(status_code=409, detail="Reversal exceeds the receipt amount still applied.")
    reversal = RentReceiptReversal(
        receipt_id=receipt.id,
        owner_id=owner_id,
        amount=payload.amount,
        reason=payload.reason,
        reversed_at=utc_now(),
        recorded_by_user_id=authenticated.user.id,
    )
    db.add(reversal)
    db.flush()
    add_audit(
        db,
        authenticated,
        "rent_receipt_reversed",
        "rent_receipt_reversal",
        reversal.id,
        payload.reason,
    )
    db.commit()
    db.refresh(reversal)
    return {
        "id": str(reversal.id),
        "receipt_id": str(reversal.receipt_id),
        "charge_id": str(charge.id),
        "amount": f"{reversal.amount:.2f}",
        "reason": reversal.reason,
        "reversed_at": reversal.reversed_at.isoformat(),
    }
