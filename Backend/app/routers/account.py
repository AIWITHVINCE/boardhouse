from __future__ import annotations

from datetime import datetime, timezone
from typing import Any
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field, SecretStr
from pwdlib import exceptions as pwd_exceptions
from sqlalchemy.exc import IntegrityError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import (
    AuthenticatedUser,
    clear_session_cookie,
    deactivate_user,
    get_authenticated_privacy_reviewer,
    get_authenticated_user,
    password_hash,
    utc_now,
)
from app.db.models import (
    AccountClosureRequest,
    Owner,
    StayRequest,
    Subscription,
    SubscriptionPlan,
    User,
    VerificationCase,
)
from app.db.session import get_db


router = APIRouter(prefix="/api/v1/account", tags=["account and privacy"])


class ClosureConfirmation(BaseModel):
    model_config = ConfigDict(extra="forbid")

    password: SecretStr = Field(min_length=1, max_length=128)


def _timestamp(value: datetime | None) -> str | None:
    return value.isoformat() if value is not None else None


@router.get("/export")
def export_account_data(
    authenticated: AuthenticatedUser = Depends(get_authenticated_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Export the account holder's own account, profile, and renter request data."""
    user = authenticated.user
    result: dict[str, Any] = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "scope": "Account identity, account timestamps, owner profile metadata, and renter stay requests submitted by this account.",
        "not_included": [
            "Owner-managed tenant records and property or financial records",
            "Uploaded verification document contents",
        ],
        "account": {
            "email": user.email,
            "platform_role": user.platform_role,
            "created_at": _timestamp(user.created_at),
            "updated_at": _timestamp(user.updated_at),
            "account_state": user.account_state,
        },
        "owner_profile": None,
        "verification": None,
        "subscription": None,
        "stay_requests": [],
    }

    owner = db.scalar(select(Owner).where(Owner.user_id == user.id))
    if owner is not None:
        result["owner_profile"] = {
            "phone_number": owner.phone_number,
            "phone_public": owner.phone_public,
            "verification_status": owner.verification_status,
        }
        case = db.scalar(select(VerificationCase).where(VerificationCase.owner_id == owner.id))
        if case is not None:
            result["verification"] = {
                "status": case.status,
                "submitted_at": _timestamp(case.submitted_at),
                "finalized_at": _timestamp(case.finalized_at),
                "retention_until": _timestamp(case.retention_until),
            }
        subscription = db.execute(
            select(Subscription, SubscriptionPlan)
            .join(SubscriptionPlan, SubscriptionPlan.id == Subscription.plan_id)
            .where(Subscription.owner_id == owner.id)
            .order_by(Subscription.started_at.desc())
        ).first()
        if subscription is not None:
            record, plan = subscription
            result["subscription"] = {
                "status": record.status,
                "plan_code": plan.code,
                "started_at": _timestamp(record.started_at),
                "current_period_start": _timestamp(record.current_period_start),
                "current_period_end": _timestamp(record.current_period_end),
            }

    requests = db.scalars(
        select(StayRequest)
        .where(StayRequest.renter_user_id == user.id)
        .order_by(StayRequest.created_at)
    ).all()
    result["stay_requests"] = [
        {
            "property_id": str(item.property_id),
            "room_id": str(item.room_id),
            "renter_name": item.renter_name,
            "renter_phone": item.renter_phone,
            "message": item.message,
            "status": item.status,
            "owner_response": item.owner_response,
            "created_at": _timestamp(item.created_at),
            "updated_at": _timestamp(item.updated_at),
        }
        for item in requests
    ]
    return result


def _closure_payload(record: AccountClosureRequest) -> dict[str, str | None]:
    return {
        "id": str(record.id),
        "status": record.status,
        "requested_at": record.created_at.isoformat(),
        "confirmed_at": _timestamp(record.confirmed_at),
        "reviewed_at": _timestamp(record.reviewed_at),
    }


@router.get("/closure-request")
def get_closure_request(
    authenticated: AuthenticatedUser = Depends(get_authenticated_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    record = db.scalar(
        select(AccountClosureRequest)
        .where(AccountClosureRequest.user_id == authenticated.user.id)
        .order_by(AccountClosureRequest.created_at.desc())
        .limit(1)
    )
    return {"request": _closure_payload(record) if record is not None else None}


@router.post("/closure-request", status_code=201)
def request_account_closure(
    authenticated: AuthenticatedUser = Depends(get_authenticated_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    existing = db.scalar(
        select(AccountClosureRequest).where(
            AccountClosureRequest.user_id == authenticated.user.id,
            AccountClosureRequest.status == "pending",
        )
    )
    if existing is not None:
        return {"request": _closure_payload(existing)}
    record = AccountClosureRequest(user_id=authenticated.user.id)
    db.add(record)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        record = db.scalar(
            select(AccountClosureRequest).where(
                AccountClosureRequest.user_id == authenticated.user.id,
                AccountClosureRequest.status == "pending",
            )
        )
        if record is None:
            raise HTTPException(status_code=409, detail="Could not submit the closure request. Please try again.") from None
        return {"request": _closure_payload(record)}
    db.refresh(record)
    return {"request": _closure_payload(record)}


@router.post("/closure-request/cancel")
def cancel_account_closure_request(
    authenticated: AuthenticatedUser = Depends(get_authenticated_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    record = db.scalar(
        select(AccountClosureRequest)
        .where(
            AccountClosureRequest.user_id == authenticated.user.id,
            AccountClosureRequest.status == "pending",
        )
        .with_for_update()
    )
    if record is None:
        raise HTTPException(status_code=404, detail="No pending account closure request was found.")
    record.status = "withdrawn"
    record.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(record)
    return {"request": _closure_payload(record)}


@router.post("/closure-request/confirm")
def confirm_account_closure(
    payload: ClosureConfirmation,
    response: Response,
    authenticated: AuthenticatedUser = Depends(get_authenticated_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    user = db.scalar(select(User).where(User.id == authenticated.user.id).with_for_update())
    record = db.scalar(
        select(AccountClosureRequest)
        .where(
            AccountClosureRequest.user_id == authenticated.user.id,
            AccountClosureRequest.status == "pending",
        )
        .with_for_update()
    )
    if user is None or record is None:
        raise HTTPException(status_code=404, detail="No pending account closure request was found.")
    try:
        valid_password = password_hash.verify(payload.password.get_secret_value(), user.password_hash)
    except (pwd_exceptions.UnknownHashError, ValueError):
        valid_password = False
    if not valid_password:
        raise HTTPException(status_code=401, detail="The password is incorrect.")

    now = utc_now()
    record.status = "confirmed"
    record.confirmed_at = now
    record.updated_at = now
    deactivate_user(db, user, now)
    db.commit()
    clear_session_cookie(response)
    return {"request": _closure_payload(record)}


@router.get("/reviewer/closure-requests")
def list_closure_requests_for_review(
    authenticated: AuthenticatedUser = Depends(get_authenticated_privacy_reviewer),
    db: Session = Depends(get_db),
) -> dict[str, list[dict[str, str | None]]]:
    records = db.scalars(
        select(AccountClosureRequest)
        .where(AccountClosureRequest.status.in_(["confirmed", "under_review"]))
        .where(AccountClosureRequest.user_id != authenticated.user.id)
        .order_by(AccountClosureRequest.confirmed_at, AccountClosureRequest.id)
    ).all()
    users = {
        user.id: user.email
        for user in db.scalars(
            select(User).where(User.id.in_([record.user_id for record in records]))
        ).all()
    } if records else {}
    return {
        "items": [
            {
                **_closure_payload(record),
                "email": users.get(record.user_id),
            }
            for record in records
        ]
    }


@router.post("/reviewer/closure-requests/{request_id}/start")
def start_closure_review(
    request_id: UUID,
    authenticated: AuthenticatedUser = Depends(get_authenticated_privacy_reviewer),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    record = db.scalar(
        select(AccountClosureRequest)
        .where(AccountClosureRequest.id == request_id)
        .with_for_update()
    )
    if record is None:
        raise HTTPException(status_code=404, detail="Closure request not found.")
    if record.user_id == authenticated.user.id:
        raise HTTPException(status_code=403, detail="Reviewers cannot review their own closure request.")
    if record.status == "confirmed":
        record.status = "under_review"
        record.reviewed_at = utc_now()
        record.reviewer_user_id = authenticated.user.id
        record.updated_at = record.reviewed_at
        db.commit()
        db.refresh(record)
    elif record.status != "under_review":
        raise HTTPException(status_code=409, detail="This closure request is not awaiting review.")
    return {"request": _closure_payload(record)}
