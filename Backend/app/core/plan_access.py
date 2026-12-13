from __future__ import annotations

from datetime import datetime, timezone
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import Subscription, SubscriptionPlan


PLAN_RANK = {"free": 0, "pro": 1, "premium": 2}
BOARDLY_TIMEZONE = ZoneInfo("Asia/Manila")


def owner_local_date():
    return datetime.now(timezone.utc).astimezone(BOARDLY_TIMEZONE).date()


def owner_local_period() -> str:
    return owner_local_date().strftime("%Y-%m")


def get_owner_plan(
    db: Session,
    owner_id: UUID,
    *,
    lock_subscription: bool = False,
) -> SubscriptionPlan:
    statement = (
        select(Subscription, SubscriptionPlan)
        .join(SubscriptionPlan, SubscriptionPlan.id == Subscription.plan_id)
        .where(
            Subscription.owner_id == owner_id,
            Subscription.status.in_(["active", "past_due"]),
        )
        .order_by(Subscription.started_at.desc())
        .limit(1)
    )
    if lock_subscription:
        statement = statement.with_for_update(of=Subscription)
    current = db.execute(statement).first()
    if current is not None:
        return current[1]

    free_plan = db.scalar(
        select(SubscriptionPlan).where(
            SubscriptionPlan.code == "free",
            SubscriptionPlan.is_active.is_(True),
        )
    )
    if free_plan is None:
        raise HTTPException(status_code=503, detail="Owner plan information is unavailable.")
    return free_plan


def require_owner_plan(
    db: Session,
    owner_id: UUID,
    required_plan: str,
) -> SubscriptionPlan:
    plan = get_owner_plan(db, owner_id)
    if PLAN_RANK.get(plan.code, -1) < PLAN_RANK[required_plan]:
        label = required_plan.capitalize()
        raise HTTPException(
            status_code=403,
            detail=f"This feature is available on the {label} plan. Upgrade your plan to continue.",
        )
    return plan
