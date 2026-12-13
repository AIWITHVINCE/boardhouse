from __future__ import annotations

import re
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import AuthenticatedOwner, get_authenticated_owner
from app.db.models import AuditEvent, Subscription, SubscriptionPlan
from app.db.session import get_db


router = APIRouter(prefix="/api/v1/owner", tags=["owner profile"])
PHONE_PATTERN = re.compile(r"^\+[1-9][0-9]{1,14}$")


class OwnerProfileUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    phone_number: str | None = Field(default=None, max_length=16)
    phone_public: bool | None = None

    @field_validator("phone_number", mode="before")
    @classmethod
    def normalize_phone(cls, value: Any) -> str | None:
        if value is None:
            return None
        normalized = str(value).strip().replace(" ", "")
        if not PHONE_PATTERN.fullmatch(normalized):
            raise ValueError("Use an international phone number such as +639171234567.")
        return normalized

    @model_validator(mode="after")
    def validate_public_phone(self) -> "OwnerProfileUpdate":
        if self.phone_public is True and self.phone_number is None:
            raise ValueError("A phone number is required before it can be public.")
        return self


def _serialize_profile(db: Session, authenticated: AuthenticatedOwner) -> dict[str, Any]:
    subscription = db.execute(
        select(Subscription, SubscriptionPlan)
        .join(SubscriptionPlan, SubscriptionPlan.id == Subscription.plan_id)
        .where(
            Subscription.owner_id == authenticated.owner.id,
            Subscription.status.in_(["active", "past_due"]),
        )
        .order_by(Subscription.started_at.desc())
    ).first()
    plan = subscription[1] if subscription else None
    subscription_record = subscription[0] if subscription else None
    return {
        "owner_id": str(authenticated.owner.id),
        "phone_number": authenticated.owner.phone_number,
        "phone_public": authenticated.owner.phone_public,
        "verification_status": authenticated.owner.verification_status,
        "subscription": {
            "status": subscription_record.status,
            "plan_code": plan.code,
            "plan_name": plan.name,
            "monthly_price": str(plan.monthly_price),
            "currency": plan.currency,
            "max_properties": plan.max_properties,
            "max_rooms": plan.max_rooms,
        } if plan and subscription_record else None,
    }


@router.get("/profile")
def get_profile(
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return _serialize_profile(db, authenticated)


@router.patch("/profile")
def update_profile(
    payload: OwnerProfileUpdate,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    updates = payload.model_dump(exclude_unset=True)
    if not updates:
        raise HTTPException(status_code=422, detail="Provide at least one profile field to update.")
    next_phone = updates.get("phone_number", authenticated.owner.phone_number)
    next_public = updates.get("phone_public", authenticated.owner.phone_public)
    if next_public and not next_phone:
        raise HTTPException(status_code=422, detail="A phone number is required before it can be public.")

    changed = any(getattr(authenticated.owner, key) != value for key, value in updates.items())
    for field, value in updates.items():
        setattr(authenticated.owner, field, value)
    if changed:
        db.add(
            AuditEvent(
                owner_id=authenticated.owner.id,
                actor_user_id=authenticated.user.id,
                action="owner_contact_updated",
                entity_type="owner",
                entity_id=authenticated.owner.id,
            )
        )
    db.commit()
    db.refresh(authenticated.owner)
    return _serialize_profile(db, authenticated)
