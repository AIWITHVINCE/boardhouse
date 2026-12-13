from __future__ import annotations

from csv import writer
from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal
from io import StringIO
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.money import Money
from app.core.plan_access import get_owner_plan, owner_local_date, require_owner_plan
from app.core.security import AuthenticatedOwner, get_authenticated_owner, utc_now
from app.db.models import (
    AuditEvent,
    Expense,
    IncomeEntry,
    Property,
    RentCharge,
    RentReceipt,
    RentReceiptReversal,
    Room,
    RoomAssignment,
    Tenant,
)
from app.db.session import get_db


router = APIRouter(prefix="/api/v1", tags=["owner finances"])
MAX_CATEGORY_LENGTH = 100
MAX_DESCRIPTION_LENGTH = 2000


class FinancialEntryCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    amount: Money
    category: Annotated[str, Field(min_length=1, max_length=MAX_CATEGORY_LENGTH)]
    description: Annotated[str, Field(max_length=MAX_DESCRIPTION_LENGTH)] = ""
    replacement_for_id: UUID | None = None

    @field_validator("category")
    @classmethod
    def validate_category(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned or any(ord(char) < 32 or 127 <= ord(char) <= 159 for char in cleaned):
            raise ValueError("Enter a valid category.")
        return cleaned

    @field_validator("description")
    @classmethod
    def trim_description(cls, value: str) -> str:
        cleaned = value.strip()
        if any(ord(char) < 32 and char not in "\t\n\r" or 127 <= ord(char) <= 159 for char in cleaned):
            raise ValueError("Enter a valid description.")
        return cleaned


class IncomeCreate(FinancialEntryCreate):
    received_date: date


class ExpenseCreate(FinancialEntryCreate):
    paid_date: date


class VoidEntry(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reason: Annotated[str, Field(min_length=1, max_length=1000)]

    @field_validator("reason")
    @classmethod
    def validate_reason(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("A reason is required.")
        return cleaned


def owned_property(db: Session, property_id: UUID, owner_id: UUID) -> Property:
    record = db.scalar(
        select(Property).where(Property.id == property_id, Property.owner_id == owner_id)
    )
    if record is None:
        raise HTTPException(status_code=404, detail="Property not found.")
    return record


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


def income_payload(entry: IncomeEntry) -> dict:
    return {
        "id": str(entry.id),
        "property_id": str(entry.property_id),
        "amount": f"{entry.amount:.2f}",
        "received_date": entry.received_date.isoformat(),
        "category": entry.category,
        "description": entry.description,
        "voided_at": entry.voided_at.isoformat() if entry.voided_at else None,
        "void_reason": entry.void_reason,
        "predecessor_entry_id": str(entry.predecessor_entry_id) if entry.predecessor_entry_id else None,
        "replacement_entry_id": str(entry.replacement_entry_id) if entry.replacement_entry_id else None,
        "recorded_at": entry.created_at.isoformat(),
    }


def expense_payload(entry: Expense) -> dict:
    return {
        "id": str(entry.id),
        "property_id": str(entry.property_id),
        "amount": f"{entry.amount:.2f}",
        "paid_date": entry.paid_date.isoformat(),
        "category": entry.category,
        "description": entry.description,
        "voided_at": entry.voided_at.isoformat() if entry.voided_at else None,
        "void_reason": entry.void_reason,
        "predecessor_expense_id": str(entry.predecessor_expense_id) if entry.predecessor_expense_id else None,
        "replacement_expense_id": str(entry.replacement_expense_id) if entry.replacement_expense_id else None,
        "recorded_at": entry.created_at.isoformat(),
    }


def apply_income_predecessor(
    db: Session,
    entry: IncomeEntry,
    predecessor_id: UUID | None,
    owner_id: UUID,
    property_id: UUID,
) -> None:
    if predecessor_id is None:
        return
    predecessor = db.scalar(
        select(IncomeEntry)
        .where(IncomeEntry.id == predecessor_id, IncomeEntry.owner_id == owner_id)
        .with_for_update()
    )
    if predecessor is None:
        raise HTTPException(status_code=404, detail="Income entry not found.")
    if predecessor.property_id != property_id:
        raise HTTPException(status_code=404, detail="Income entry not found.")
    if predecessor.voided_at is None or predecessor.replacement_entry_id is not None:
        raise HTTPException(status_code=409, detail="The income entry cannot be replaced.")
    entry.predecessor_entry_id = predecessor.id
    predecessor.replacement_entry_id = entry.id


def apply_expense_predecessor(
    db: Session,
    entry: Expense,
    predecessor_id: UUID | None,
    owner_id: UUID,
    property_id: UUID,
) -> None:
    if predecessor_id is None:
        return
    predecessor = db.scalar(
        select(Expense)
        .where(Expense.id == predecessor_id, Expense.owner_id == owner_id)
        .with_for_update()
    )
    if predecessor is None:
        raise HTTPException(status_code=404, detail="Expense not found.")
    if predecessor.property_id != property_id:
        raise HTTPException(status_code=404, detail="Expense not found.")
    if predecessor.voided_at is None or predecessor.replacement_expense_id is not None:
        raise HTTPException(status_code=409, detail="The expense cannot be replaced.")
    entry.predecessor_expense_id = predecessor.id
    predecessor.replacement_expense_id = entry.id


@router.get("/properties/{property_id}/income")
def list_income(
    property_id: UUID,
    include_voided: bool = False,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict:
    require_owner_plan(db, authenticated.owner.id, "pro")
    owned_property(db, property_id, authenticated.owner.id)
    statement = select(IncomeEntry).where(
        IncomeEntry.property_id == property_id,
        IncomeEntry.owner_id == authenticated.owner.id,
    )
    if not include_voided:
        statement = statement.where(IncomeEntry.voided_at.is_(None))
    entries = db.scalars(statement.order_by(IncomeEntry.received_date.desc(), IncomeEntry.created_at.desc())).all()
    return {"items": [income_payload(entry) for entry in entries]}


@router.post("/properties/{property_id}/income", status_code=201)
def create_income(
    property_id: UUID,
    payload: IncomeCreate,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict:
    require_owner_plan(db, authenticated.owner.id, "pro")
    owned_property(db, property_id, authenticated.owner.id)
    entry = IncomeEntry(
        property_id=property_id,
        owner_id=authenticated.owner.id,
        amount=payload.amount,
        received_date=payload.received_date,
        category=payload.category,
        description=payload.description,
        recorded_by_user_id=authenticated.user.id,
    )
    db.add(entry)
    db.flush()
    apply_income_predecessor(db, entry, payload.replacement_for_id, authenticated.owner.id, property_id)
    add_audit(db, authenticated, "income_entry_created", "income_entry", entry.id)
    db.commit()
    db.refresh(entry)
    return income_payload(entry)


@router.post("/income/{entry_id}/void")
def void_income(
    entry_id: UUID,
    payload: VoidEntry,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict:
    require_owner_plan(db, authenticated.owner.id, "pro")
    entry = db.scalar(
        select(IncomeEntry)
        .where(IncomeEntry.id == entry_id, IncomeEntry.owner_id == authenticated.owner.id)
        .with_for_update()
    )
    if entry is None:
        raise HTTPException(status_code=404, detail="Income entry not found.")
    if entry.voided_at is not None:
        raise HTTPException(status_code=409, detail="The income entry is already void.")
    entry.voided_at = utc_now()
    entry.void_reason = payload.reason
    add_audit(db, authenticated, "income_entry_voided", "income_entry", entry.id, payload.reason)
    db.commit()
    db.refresh(entry)
    return income_payload(entry)


@router.get("/properties/{property_id}/expenses")
def list_expenses(
    property_id: UUID,
    include_voided: bool = False,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict:
    require_owner_plan(db, authenticated.owner.id, "pro")
    owned_property(db, property_id, authenticated.owner.id)
    statement = select(Expense).where(
        Expense.property_id == property_id,
        Expense.owner_id == authenticated.owner.id,
    )
    if not include_voided:
        statement = statement.where(Expense.voided_at.is_(None))
    entries = db.scalars(statement.order_by(Expense.paid_date.desc(), Expense.created_at.desc())).all()
    return {"items": [expense_payload(entry) for entry in entries]}


@router.post("/properties/{property_id}/expenses", status_code=201)
def create_expense(
    property_id: UUID,
    payload: ExpenseCreate,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict:
    require_owner_plan(db, authenticated.owner.id, "pro")
    owned_property(db, property_id, authenticated.owner.id)
    entry = Expense(
        property_id=property_id,
        owner_id=authenticated.owner.id,
        amount=payload.amount,
        paid_date=payload.paid_date,
        category=payload.category,
        description=payload.description,
        recorded_by_user_id=authenticated.user.id,
    )
    db.add(entry)
    db.flush()
    apply_expense_predecessor(db, entry, payload.replacement_for_id, authenticated.owner.id, property_id)
    add_audit(db, authenticated, "expense_created", "expense", entry.id)
    db.commit()
    db.refresh(entry)
    return expense_payload(entry)


@router.post("/expenses/{entry_id}/void")
def void_expense(
    entry_id: UUID,
    payload: VoidEntry,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict:
    require_owner_plan(db, authenticated.owner.id, "pro")
    entry = db.scalar(
        select(Expense)
        .where(Expense.id == entry_id, Expense.owner_id == authenticated.owner.id)
        .with_for_update()
    )
    if entry is None:
        raise HTTPException(status_code=404, detail="Expense not found.")
    if entry.voided_at is not None:
        raise HTTPException(status_code=409, detail="The expense is already void.")
    entry.voided_at = utc_now()
    entry.void_reason = payload.reason
    add_audit(db, authenticated, "expense_voided", "expense", entry.id, payload.reason)
    db.commit()
    db.refresh(entry)
    return expense_payload(entry)


def _money_sum(db: Session, statement) -> Decimal:
    return Decimal(db.scalar(statement) or 0)


@router.get("/dashboard/summary")
def dashboard_summary(
    from_date: date = Query(alias="from"),
    to_date: date = Query(alias="to"),
    property_id: UUID | None = Query(default=None),
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict:
    owner_id = authenticated.owner.id
    plan = get_owner_plan(db, owner_id)
    if from_date > to_date:
        raise HTTPException(status_code=422, detail="The start date must not be after the end date.")
    if plan.code == "free":
        today = owner_local_date()
        current_month_start = date(today.year, today.month, 1)
        if from_date != current_month_start or to_date != today:
            raise HTTPException(status_code=403, detail="Free plan dashboards are limited to the current month.")
    if property_id is not None:
        owned_property(db, property_id, owner_id)
    end_exclusive = datetime.combine(to_date + timedelta(days=1), time.min, tzinfo=timezone.utc)
    property_assignment_ids = (
        select(RoomAssignment.id)
        .join(Room, Room.id == RoomAssignment.room_id)
        .where(
            RoomAssignment.owner_id == owner_id,
            Room.owner_id == owner_id,
            Room.property_id == property_id,
        )
        if property_id is not None
        else None
    )

    def charge_scope(statement):
        if property_assignment_ids is not None:
            statement = statement.where(RentCharge.assignment_id.in_(property_assignment_ids))
        return statement

    def receipt_scope(statement):
        if property_assignment_ids is not None:
            statement = statement.where(
                RentReceipt.charge_id.in_(
                    select(RentCharge.id).where(
                        RentCharge.owner_id == owner_id,
                        RentCharge.assignment_id.in_(property_assignment_ids),
                    )
                )
            )
        return statement

    def reversal_scope(statement):
        if property_assignment_ids is not None:
            statement = statement.where(
                RentReceiptReversal.receipt_id.in_(
                    select(RentReceipt.id).where(
                        RentReceipt.owner_id == owner_id,
                        RentReceipt.charge_id.in_(
                            select(RentCharge.id).where(
                                RentCharge.owner_id == owner_id,
                                RentCharge.assignment_id.in_(property_assignment_ids),
                            )
                        ),
                    )
                )
            )
        return statement

    charges_due_statement = select(func.coalesce(func.sum(RentCharge.amount), 0)).where(
            RentCharge.owner_id == owner_id,
            or_(RentCharge.state == "open", RentCharge.voided_at >= end_exclusive),
            RentCharge.created_at < end_exclusive,
            RentCharge.due_date.between(from_date, to_date),
        )
    charges_due = _money_sum(db, charge_scope(charges_due_statement))
    receipt_total_statement = select(RentReceipt.charge_id, func.sum(RentReceipt.amount)).where(
        RentReceipt.owner_id == owner_id,
        RentReceipt.received_at < end_exclusive,
    )
    receipt_totals = dict(
        db.execute(receipt_scope(receipt_total_statement).group_by(RentReceipt.charge_id)).all()
    )
    reversal_total_statement = (
        select(RentReceipt.charge_id, func.sum(RentReceiptReversal.amount))
        .join(RentReceipt, RentReceipt.id == RentReceiptReversal.receipt_id)
        .where(RentReceiptReversal.owner_id == owner_id, RentReceiptReversal.reversed_at < end_exclusive)
    )
    reversed_totals = dict(db.execute(reversal_scope(reversal_total_statement).group_by(RentReceipt.charge_id)).all())
    open_charges_statement = select(RentCharge).where(
            RentCharge.owner_id == owner_id,
            or_(RentCharge.state == "open", RentCharge.voided_at >= end_exclusive),
            RentCharge.created_at < end_exclusive,
        )
    open_charges = db.scalars(charge_scope(open_charges_statement)).all()
    outstanding = Decimal("0.00")
    overdue = Decimal("0.00")
    for charge in open_charges:
        balance = max(
            Decimal("0.00"),
            charge.amount
            - Decimal(receipt_totals.get(charge.id, 0) or 0)
            + Decimal(reversed_totals.get(charge.id, 0) or 0),
        )
        outstanding += balance
        if charge.due_date < to_date:
            overdue += balance

    receipts_in_range_statement = select(func.coalesce(func.sum(RentReceipt.amount), 0)).where(
            RentReceipt.owner_id == owner_id,
            RentReceipt.received_at >= datetime.combine(from_date, time.min, tzinfo=timezone.utc),
            RentReceipt.received_at < end_exclusive,
        )
    receipts_in_range = _money_sum(db, receipt_scope(receipts_in_range_statement))
    reversals_in_range_statement = select(func.coalesce(func.sum(RentReceiptReversal.amount), 0)).where(
            RentReceiptReversal.owner_id == owner_id,
            RentReceiptReversal.reversed_at >= datetime.combine(from_date, time.min, tzinfo=timezone.utc),
            RentReceiptReversal.reversed_at < end_exclusive,
        )
    reversals_in_range = _money_sum(db, reversal_scope(reversals_in_range_statement))
    rent_received = receipts_in_range - reversals_in_range
    other_income_statement = select(func.coalesce(func.sum(IncomeEntry.amount), 0)).where(
            IncomeEntry.owner_id == owner_id,
            or_(IncomeEntry.voided_at.is_(None), IncomeEntry.voided_at >= end_exclusive),
            IncomeEntry.received_date.between(from_date, to_date),
        )
    if property_id is not None:
        other_income_statement = other_income_statement.where(IncomeEntry.property_id == property_id)
    other_income = _money_sum(db, other_income_statement)
    expenses_paid_statement = select(func.coalesce(func.sum(Expense.amount), 0)).where(
            Expense.owner_id == owner_id,
            or_(Expense.voided_at.is_(None), Expense.voided_at >= end_exclusive),
            Expense.paid_date.between(from_date, to_date),
        )
    if property_id is not None:
        expenses_paid_statement = expenses_paid_statement.where(Expense.property_id == property_id)
    expenses_paid = _money_sum(db, expenses_paid_statement)
    room_statement = select(func.count(Room.id)).where(Room.owner_id == owner_id)
    occupied_statement = select(func.count(func.distinct(RoomAssignment.room_id))).where(
        RoomAssignment.owner_id == owner_id, RoomAssignment.state == "active"
    )
    if property_id is not None:
        room_statement = room_statement.where(Room.property_id == property_id)
        occupied_statement = occupied_statement.join(Room, Room.id == RoomAssignment.room_id).where(Room.property_id == property_id)
    active_rooms = db.scalar(room_statement) or 0
    occupied_rooms = db.scalar(occupied_statement) or 0
    return {
        "period": {"from": from_date.isoformat(), "to": to_date.isoformat()},
        "basis": "cash",
        "currency": "PHP",
        "rooms": {"total": active_rooms, "occupied": occupied_rooms},
        "rent_charges_due": f"{charges_due:.2f}",
        "rent_received_net": f"{rent_received:.2f}",
        "other_income_received": f"{other_income:.2f}" if plan.code != "free" else None,
        "expenses_paid": f"{expenses_paid:.2f}" if plan.code != "free" else None,
        "outstanding_as_of_end": f"{outstanding:.2f}" if plan.code != "free" else None,
        "overdue_as_of_end": f"{overdue:.2f}" if plan.code != "free" else None,
        "net_cash_result": f"{rent_received + other_income - expenses_paid:.2f}" if plan.code != "free" else None,
    }


@router.get("/dashboard/recent-payments")
def recent_payments(
    property_id: UUID | None = Query(default=None),
    limit: Annotated[int, Query(ge=1, le=20)] = 5,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict:
    owner_id = authenticated.owner.id
    plan = get_owner_plan(db, owner_id)
    if property_id is not None:
        owned_property(db, property_id, owner_id)
    statement = (
        select(RentReceipt, RentCharge, RoomAssignment, Room, Property, Tenant)
        .join(RentCharge, RentCharge.id == RentReceipt.charge_id)
        .join(RoomAssignment, RoomAssignment.id == RentCharge.assignment_id)
        .join(Room, Room.id == RoomAssignment.room_id)
        .join(Property, Property.id == Room.property_id)
        .join(Tenant, Tenant.id == RoomAssignment.tenant_id)
        .where(
            RentReceipt.owner_id == owner_id,
            RentCharge.owner_id == owner_id,
            RoomAssignment.owner_id == owner_id,
            Room.owner_id == owner_id,
            Property.owner_id == owner_id,
            Tenant.owner_id == owner_id,
        )
        .order_by(RentReceipt.received_at.desc(), RentReceipt.created_at.desc())
        .limit(limit)
    )
    if plan.code == "free":
        today = owner_local_date()
        statement = statement.where(
            RentReceipt.received_at >= datetime(today.year, today.month, 1, tzinfo=timezone.utc),
            RentReceipt.received_at < datetime.combine(today + timedelta(days=1), time.min, tzinfo=timezone.utc),
        )
    if property_id is not None:
        statement = statement.where(Property.id == property_id)

    items = []
    for receipt, charge, assignment, room, property_record, tenant in db.execute(statement).all():
        reversed_amount = Decimal(
            db.scalar(
                select(func.coalesce(func.sum(RentReceiptReversal.amount), 0)).where(
                    RentReceiptReversal.receipt_id == receipt.id,
                    RentReceiptReversal.owner_id == owner_id,
                )
            )
            or 0
        )
        items.append(
            {
                "id": str(receipt.id),
                "property_id": str(property_record.id),
                "property_name": property_record.name,
                "room_name": room.name,
                "tenant_name": tenant.full_name,
                "charge_period": charge.period,
                "amount": f"{receipt.amount:.2f}",
                "reversed_amount": f"{reversed_amount:.2f}",
                "net_amount": f"{max(Decimal('0.00'), receipt.amount - reversed_amount):.2f}",
                "received_date": receipt.received_at.date().isoformat(),
                "recorded_at": receipt.created_at.isoformat(),
                "payment_status": "owner-recorded; not electronically verified",
            }
        )
    return {"items": items}


def _report_property_filter(property_id: UUID | None, owner_id: UUID, db: Session) -> None:
    if property_id is not None:
        owned_property(db, property_id, owner_id)


def _report_period(from_date: date, to_date: date) -> tuple[datetime, datetime]:
    if from_date > to_date:
        raise HTTPException(status_code=422, detail="The start date must not be after the end date.")
    start = datetime.combine(from_date, time.min, tzinfo=timezone.utc)
    end = datetime.combine(to_date + timedelta(days=1), time.min, tzinfo=timezone.utc)
    return start, end


def _report_money(value: Decimal) -> str:
    return f"{value.quantize(Decimal('0.01')):.2f}"


def _report_rows(rows: dict[str, Decimal]) -> list[dict[str, str]]:
    return [
        {"category": category, "amount": _report_money(amount)}
        for category, amount in sorted(rows.items(), key=lambda item: item[0].lower())
        if amount != 0
    ]


def _financial_report_payload(
    db: Session,
    owner_id: UUID,
    from_date: date,
    to_date: date,
    property_id: UUID | None,
) -> dict:
    start, end = _report_period(from_date, to_date)
    date_filter_income = [
        IncomeEntry.owner_id == owner_id,
        IncomeEntry.received_date.between(from_date, to_date),
        or_(IncomeEntry.voided_at.is_(None), IncomeEntry.voided_at >= end),
    ]
    date_filter_expenses = [
        Expense.owner_id == owner_id,
        Expense.paid_date.between(from_date, to_date),
        or_(Expense.voided_at.is_(None), Expense.voided_at >= end),
    ]
    if property_id is not None:
        date_filter_income.append(IncomeEntry.property_id == property_id)
        date_filter_expenses.append(Expense.property_id == property_id)

    income_by_category: dict[str, Decimal] = {}
    expense_by_category: dict[str, Decimal] = {}
    periods: dict[str, dict[str, Decimal]] = {}

    def period_bucket(value: date) -> dict[str, Decimal]:
        return periods.setdefault(value.strftime("%Y-%m"), {"income": Decimal("0"), "expenses": Decimal("0")})

    for received_date, category, amount in db.execute(
        select(IncomeEntry.received_date, IncomeEntry.category, IncomeEntry.amount)
        .where(*date_filter_income)
    ).all():
        income_by_category[category] = income_by_category.get(category, Decimal("0")) + amount
        period_bucket(received_date)["income"] += amount

    for paid_date, category, amount in db.execute(
        select(Expense.paid_date, Expense.category, Expense.amount)
        .where(*date_filter_expenses)
    ).all():
        expense_by_category[category] = expense_by_category.get(category, Decimal("0")) + amount
        period_bucket(paid_date)["expenses"] += amount

    receipt_statement = (
        select(RentReceipt.received_at, RentReceipt.amount)
        .join(RentCharge, RentCharge.id == RentReceipt.charge_id)
        .join(RoomAssignment, RoomAssignment.id == RentCharge.assignment_id)
        .join(Room, Room.id == RoomAssignment.room_id)
        .where(
            RentReceipt.owner_id == owner_id,
            RentCharge.owner_id == owner_id,
            RoomAssignment.owner_id == owner_id,
            Room.owner_id == owner_id,
            RentReceipt.received_at >= start,
            RentReceipt.received_at < end,
        )
    )
    reversal_statement = (
        select(RentReceiptReversal.reversed_at, RentReceiptReversal.amount)
        .join(RentReceipt, RentReceipt.id == RentReceiptReversal.receipt_id)
        .join(RentCharge, RentCharge.id == RentReceipt.charge_id)
        .join(RoomAssignment, RoomAssignment.id == RentCharge.assignment_id)
        .join(Room, Room.id == RoomAssignment.room_id)
        .where(
            RentReceiptReversal.owner_id == owner_id,
            RentReceipt.owner_id == owner_id,
            RentCharge.owner_id == owner_id,
            RoomAssignment.owner_id == owner_id,
            Room.owner_id == owner_id,
            RentReceiptReversal.reversed_at >= start,
            RentReceiptReversal.reversed_at < end,
        )
    )
    if property_id is not None:
        receipt_statement = receipt_statement.where(Room.property_id == property_id)
        reversal_statement = reversal_statement.where(Room.property_id == property_id)

    for received_at, amount in db.execute(receipt_statement).all():
        income_by_category["Rent"] = income_by_category.get("Rent", Decimal("0")) + amount
        period_bucket(received_at.date())["income"] += amount
    for reversed_at, amount in db.execute(reversal_statement).all():
        income_by_category["Rent"] = income_by_category.get("Rent", Decimal("0")) - amount
        period_bucket(reversed_at.date())["income"] -= amount

    total_income = sum(income_by_category.values(), Decimal("0"))
    total_expenses = sum(expense_by_category.values(), Decimal("0"))
    return {
        "period": {"from": from_date.isoformat(), "to": to_date.isoformat()},
        "property_id": str(property_id) if property_id else None,
        "currency": "PHP",
        "basis": "cash",
        "totals": {
            "rent_received": _report_money(income_by_category.get("Rent", Decimal("0"))),
            "other_income": _report_money(total_income - income_by_category.get("Rent", Decimal("0"))),
            "total_income": _report_money(total_income),
            "expenses": _report_money(total_expenses),
            "net_cash_result": _report_money(total_income - total_expenses),
        },
        "income_by_category": _report_rows(income_by_category),
        "expenses_by_category": _report_rows(expense_by_category),
        "period_breakdown": [
            {
                "period": period,
                "income": _report_money(values["income"]),
                "expenses": _report_money(values["expenses"]),
                "net_cash_result": _report_money(values["income"] - values["expenses"]),
            }
            for period, values in sorted(periods.items())
        ],
    }


@router.get("/reports/financial")
def financial_report(
    from_date: date = Query(alias="from"),
    to_date: date = Query(alias="to"),
    property_id: UUID | None = Query(default=None),
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict:
    require_owner_plan(db, authenticated.owner.id, "pro")
    owner_id = authenticated.owner.id
    _report_property_filter(property_id, owner_id, db)
    return _financial_report_payload(db, owner_id, from_date, to_date, property_id)


@router.get("/reports/financial.csv")
def financial_report_csv(
    from_date: date = Query(alias="from"),
    to_date: date = Query(alias="to"),
    property_id: UUID | None = Query(default=None),
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> StreamingResponse:
    require_owner_plan(db, authenticated.owner.id, "pro")
    owner_id = authenticated.owner.id
    _report_property_filter(property_id, owner_id, db)
    report = _financial_report_payload(db, owner_id, from_date, to_date, property_id)
    content = StringIO()
    csv = writer(content)
    csv.writerow(["Period", "Income category", "Income", "Expense category", "Expenses", "Net cash result"])
    income = {item["category"]: item["amount"] for item in report["income_by_category"]}
    expenses = {item["category"]: item["amount"] for item in report["expenses_by_category"]}
    for row in report["period_breakdown"]:
        csv.writerow([row["period"], "; ".join(f"{key}: {value}" for key, value in income.items()), row["income"], "; ".join(f"{key}: {value}" for key, value in expenses.items()), row["expenses"], row["net_cash_result"]])
    return StreamingResponse(
        iter([content.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=boardly-financial-report.csv"},
    )


@router.get("/reports/occupancy")
def occupancy_report(
    from_date: date = Query(alias="from"),
    to_date: date = Query(alias="to"),
    property_id: UUID | None = Query(default=None),
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict:
    require_owner_plan(db, authenticated.owner.id, "pro")
    _report_period(from_date, to_date)
    owner_id = authenticated.owner.id
    _report_property_filter(property_id, owner_id, db)
    statement = select(Property).where(Property.owner_id == owner_id)
    if property_id is not None:
        statement = statement.where(Property.id == property_id)
    properties = db.scalars(statement.order_by(Property.name)).all()
    items = []
    for property_record in properties:
        total_rooms = db.scalar(select(func.count(Room.id)).where(Room.owner_id == owner_id, Room.property_id == property_record.id)) or 0
        occupied_rooms = db.scalar(
            select(func.count(func.distinct(RoomAssignment.room_id)))
            .join(Room, Room.id == RoomAssignment.room_id)
            .where(RoomAssignment.owner_id == owner_id, RoomAssignment.state == "active", Room.property_id == property_record.id)
        ) or 0
        available_rooms = max(0, total_rooms - occupied_rooms)
        items.append({
            "property_id": str(property_record.id),
            "property_name": property_record.name,
            "total_rooms": total_rooms,
            "occupied_rooms": occupied_rooms,
            "available_rooms": available_rooms,
            "occupancy_rate": _report_money(Decimal(occupied_rooms * 100) / total_rooms) if total_rooms else "0.00",
        })
    return {"period": {"from": from_date.isoformat(), "to": to_date.isoformat()}, "items": items}


@router.get("/audit-events")
def list_audit_events(
    entity_type: Literal["property", "room", "tenant", "room_assignment", "rent_charge", "rent_receipt", "rent_receipt_reversal", "income_entry", "expense"] | None = None,
    entity_id: UUID | None = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0, le=10000)] = 0,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict:
    statement = select(AuditEvent).where(AuditEvent.owner_id == authenticated.owner.id)
    if entity_type:
        statement = statement.where(AuditEvent.entity_type == entity_type)
    if entity_id:
        statement = statement.where(AuditEvent.entity_id == entity_id)
    events = db.scalars(
        statement.order_by(AuditEvent.occurred_at.desc(), AuditEvent.id).limit(limit).offset(offset)
    ).all()
    return {
        "items": [
            {
                "id": str(event.id),
                "action": event.action,
                "entity_type": event.entity_type,
                "entity_id": str(event.entity_id),
                "occurred_at": event.occurred_at.isoformat(),
                "reason": event.reason,
            }
            for event in events
        ]
    }
