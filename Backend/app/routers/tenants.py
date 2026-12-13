from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security import AuthenticatedOwner, get_authenticated_owner
from app.db.models import AuditEvent, RoomAssignment, Tenant
from app.db.session import get_db


router = APIRouter(prefix="/api/v1", tags=["tenants"])
FULL_NAME_MAX = 200
ANONYMIZED_LABEL = "Former tenant"


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


class TenantCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    full_name: Annotated[str, Field(min_length=1, max_length=FULL_NAME_MAX)]
    phone_number: Annotated[str | None, Field(max_length=16)] = None
    privacy_notice_communicated: bool

    @field_validator("full_name")
    @classmethod
    def normalize_full_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned or any(ord(char) < 32 or 127 <= ord(char) <= 159 for char in cleaned):
            raise ValueError("Enter a valid tenant name.")
        return cleaned

    @field_validator("phone_number")
    @classmethod
    def validate_phone_number(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not re.fullmatch(r"\+[1-9][0-9]{1,14}", cleaned):
            raise ValueError("Enter a phone number in international E.164 format.")
        return cleaned

    @model_validator(mode="after")
    def require_notice_acknowledgment(self):
        if self.privacy_notice_communicated is not True:
            raise ValueError("Confirm that the tenant privacy notice was communicated.")
        return self


class TenantUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    full_name: Annotated[str, Field(min_length=1, max_length=FULL_NAME_MAX)] | None = None
    phone_number: Annotated[str | None, Field(max_length=16)] = None

    @field_validator("full_name")
    @classmethod
    def normalize_full_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned or any(ord(char) < 32 or 127 <= ord(char) <= 159 for char in cleaned):
            raise ValueError("Enter a valid tenant name.")
        return cleaned

    @field_validator("phone_number")
    @classmethod
    def validate_phone_number(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not re.fullmatch(r"\+[1-9][0-9]{1,14}", cleaned):
            raise ValueError("Enter a phone number in international E.164 format.")
        return cleaned

    @model_validator(mode="after")
    def require_an_update(self):
        if not self.model_fields_set:
            raise ValueError("Provide at least one field to update.")
        return self


class RetentionReview(BaseModel):
    model_config = ConfigDict(extra="forbid")

    retention_reviewed: bool
    no_identifiable_data_needed: bool

    @model_validator(mode="after")
    def require_clearance(self):
        if self.retention_reviewed is not True or self.no_identifiable_data_needed is not True:
            raise ValueError("Confirm that retention requirements were reviewed and identifiable data is no longer needed.")
        return self


def tenant_payload(tenant: Tenant) -> dict:
    return {
        "id": str(tenant.id),
        "full_name": tenant.full_name,
        "phone_number": tenant.phone_number,
        "has_linked_renter_account": tenant.renter_user_id is not None,
        "privacy_notice_acknowledged_at": (
            tenant.privacy_notice_acknowledged_at.isoformat()
            if tenant.privacy_notice_acknowledged_at
            else None
        ),
        "archived_at": tenant.archived_at.isoformat() if tenant.archived_at else None,
        "anonymized_at": tenant.anonymized_at.isoformat() if tenant.anonymized_at else None,
        "created_at": tenant.created_at.isoformat(),
        "updated_at": tenant.updated_at.isoformat(),
    }


def add_tenant_audit(db: Session, authenticated: AuthenticatedOwner, action: str, tenant_id: UUID) -> None:
    db.add(
        AuditEvent(
            owner_id=authenticated.owner.id,
            actor_user_id=authenticated.user.id,
            action=action,
            entity_type="tenant",
            entity_id=tenant_id,
        )
    )


def get_owned_tenant(db: Session, tenant_id: UUID, owner_id: UUID, *, lock: bool = False) -> Tenant:
    statement = select(Tenant).where(Tenant.id == tenant_id, Tenant.owner_id == owner_id)
    if lock:
        statement = statement.with_for_update()
    tenant = db.scalar(statement)
    if tenant is None:
        raise HTTPException(status_code=404, detail="Tenant not found.")
    return tenant


def tenant_has_active_assignment(db: Session, tenant_id: UUID, owner_id: UUID) -> bool:
    return db.scalar(
        select(RoomAssignment.id).where(
            RoomAssignment.tenant_id == tenant_id,
            RoomAssignment.owner_id == owner_id,
            RoomAssignment.state == "active",
        ).limit(1)
    ) is not None


@router.get("/tenants")
def list_tenants(
    include_archived: bool = False,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict[str, list[dict]]:
    statement = select(Tenant).where(Tenant.owner_id == authenticated.owner.id)
    if not include_archived:
        statement = statement.where(Tenant.archived_at.is_(None))
    tenants = db.scalars(statement.order_by(Tenant.full_name, Tenant.id)).all()
    return {"items": [tenant_payload(tenant) for tenant in tenants]}


@router.post("/tenants", status_code=201)
def create_tenant(
    payload: TenantCreate,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict:
    tenant = Tenant(
        owner_id=authenticated.owner.id,
        full_name=payload.full_name,
        phone_number=payload.phone_number,
        privacy_notice_acknowledged_at=now_utc(),
    )
    db.add(tenant)
    db.flush()
    add_tenant_audit(db, authenticated, "tenant_created_notice_acknowledged", tenant.id)
    db.commit()
    db.refresh(tenant)
    return tenant_payload(tenant)


@router.get("/tenants/{tenant_id}")
def get_tenant(
    tenant_id: UUID,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict:
    return tenant_payload(get_owned_tenant(db, tenant_id, authenticated.owner.id))


@router.patch("/tenants/{tenant_id}")
def update_tenant(
    tenant_id: UUID,
    payload: TenantUpdate,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict:
    tenant = get_owned_tenant(db, tenant_id, authenticated.owner.id, lock=True)
    if tenant.anonymized_at is not None:
        raise HTTPException(status_code=409, detail="An anonymized tenant record cannot be edited.")
    if tenant.archived_at is not None:
        raise HTTPException(status_code=409, detail="Restore the tenant before editing it.")
    changes = payload.model_dump(exclude_unset=True)
    if not changes:
        raise HTTPException(status_code=422, detail="Provide at least one field to update.")
    for field, value in changes.items():
        setattr(tenant, field, value)
    add_tenant_audit(db, authenticated, "tenant_updated", tenant.id)
    db.commit()
    db.refresh(tenant)
    return tenant_payload(tenant)


@router.post("/tenants/{tenant_id}/archive")
def archive_tenant(
    tenant_id: UUID,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict:
    tenant = get_owned_tenant(db, tenant_id, authenticated.owner.id, lock=True)
    if tenant_has_active_assignment(db, tenant.id, authenticated.owner.id):
        raise HTTPException(status_code=409, detail="End the tenant's active room assignment before archiving.")
    if tenant.archived_at is None:
        tenant.archived_at = now_utc()
        add_tenant_audit(db, authenticated, "tenant_archived", tenant.id)
        db.commit()
        db.refresh(tenant)
    return tenant_payload(tenant)


@router.post("/tenants/{tenant_id}/restore")
def restore_tenant(
    tenant_id: UUID,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict:
    tenant = get_owned_tenant(db, tenant_id, authenticated.owner.id, lock=True)
    if tenant.anonymized_at is not None:
        raise HTTPException(status_code=409, detail="An anonymized record cannot be restored as identifiable data.")
    if tenant.archived_at is not None:
        tenant.archived_at = None
        add_tenant_audit(db, authenticated, "tenant_restored", tenant.id)
        db.commit()
        db.refresh(tenant)
    return tenant_payload(tenant)


@router.post("/tenants/{tenant_id}/anonymize")
def anonymize_tenant(
    tenant_id: UUID,
    payload: RetentionReview,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict:
    tenant = get_owned_tenant(db, tenant_id, authenticated.owner.id, lock=True)
    if tenant_has_active_assignment(db, tenant.id, authenticated.owner.id):
        raise HTTPException(status_code=409, detail="End the tenant's active room assignment before anonymizing.")
    if tenant.anonymized_at is None:
        now = now_utc()
        tenant.full_name = ANONYMIZED_LABEL
        tenant.phone_number = None
        tenant.archived_at = tenant.archived_at or now
        tenant.anonymized_at = now
        add_tenant_audit(db, authenticated, "tenant_identifiers_anonymized_after_retention_review", tenant.id)
        db.commit()
        db.refresh(tenant)
    return tenant_payload(tenant)


@router.delete("/tenants/{tenant_id}", status_code=204)
def delete_unreferenced_tenant(
    tenant_id: UUID,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> None:
    tenant = get_owned_tenant(db, tenant_id, authenticated.owner.id, lock=True)
    assignment_exists = db.scalar(
        select(RoomAssignment.id).where(
            RoomAssignment.tenant_id == tenant.id,
            RoomAssignment.owner_id == authenticated.owner.id,
        ).limit(1)
    ) is not None
    if assignment_exists:
        raise HTTPException(
            status_code=409,
            detail="This tenant has assignment history. Archive or anonymize the profile to preserve linked records.",
        )
    tenant_id_for_audit = tenant.id
    db.delete(tenant)
    add_tenant_audit(db, authenticated, "tenant_deleted_without_assignment_history", tenant_id_for_audit)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Tenant could not be removed.") from None


@router.get("/tenants/{tenant_id}/audit-events")
def list_tenant_audit_events(
    tenant_id: UUID,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict[str, list[dict]]:
    get_owned_tenant(db, tenant_id, authenticated.owner.id)
    events = db.scalars(
        select(AuditEvent)
        .where(
            AuditEvent.owner_id == authenticated.owner.id,
            AuditEvent.entity_type == "tenant",
            AuditEvent.entity_id == tenant_id,
        )
        .order_by(AuditEvent.occurred_at.desc())
        .limit(limit)
    ).all()
    return {
        "items": [
            {
                "id": str(event.id),
                "action": event.action,
                "occurred_at": event.occurred_at.isoformat(),
                "entity_id": str(event.entity_id),
            }
            for event in events
        ]
    }
