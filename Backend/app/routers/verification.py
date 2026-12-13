from __future__ import annotations

from datetime import timedelta
from typing import Annotated, Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import (
    AuthenticatedOwner,
    AuthenticatedUser,
    get_authenticated_owner,
    get_authenticated_reviewer,
    utc_now,
)
from app.core.verification_storage import (
    delete_document,
    document_path,
    save_document,
)
from app.db.models import Owner, VerificationCase, VerificationDocument, VerificationReview
from app.db.session import get_db


router = APIRouter(prefix="/api/v1/verification", tags=["verification"])
DocumentType = Literal["national_id", "business_permit"]
Decision = Literal["approved", "rejected", "needs_more_information", "suspended"]
FINAL_DECISIONS = {"approved", "rejected", "suspended"}


class ReviewDecision(BaseModel):
    model_config = ConfigDict(extra="forbid")

    decision: Decision
    reason: Annotated[str, Field(min_length=5, max_length=2000)]


def _case_for_owner(db: Session, owner_id: UUID, *, lock: bool = False) -> VerificationCase:
    query = select(VerificationCase).where(VerificationCase.owner_id == owner_id)
    if lock:
        query = query.with_for_update()
    case = db.scalar(query)
    if case is None:
        case = VerificationCase(owner_id=owner_id)
        db.add(case)
        db.flush()
    return case


def _document_payload(document: VerificationDocument) -> dict[str, object]:
    return {
        "id": str(document.id),
        "document_type": document.document_type,
        "status": document.status,
        "filename": document.original_filename,
        "content_type": document.content_type,
        "size_bytes": document.size_bytes,
        "uploaded_at": document.created_at.isoformat(),
    }


def _case_payload(db: Session, case: VerificationCase) -> dict[str, object]:
    documents = db.scalars(
        select(VerificationDocument)
        .where(VerificationDocument.case_id == case.id)
        .order_by(VerificationDocument.document_type)
    ).all()
    return {
        "id": str(case.id),
        "status": case.status,
        "submitted_at": case.submitted_at.isoformat() if case.submitted_at else None,
        "finalized_at": case.finalized_at.isoformat() if case.finalized_at else None,
        "retention_until": case.retention_until.isoformat() if case.retention_until else None,
        "reviewer_note": case.reviewer_note,
        "documents": [_document_payload(document) for document in documents],
    }


@router.get("/me")
def get_my_verification(
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    case = _case_for_owner(db, authenticated.owner.id)
    db.commit()
    return _case_payload(db, case)


@router.post("/documents/{document_type}", status_code=201)
def upload_verification_document(
    document_type: DocumentType,
    document: UploadFile = File(...),
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    if authenticated.owner.verification_status in {"verified", "suspended"}:
        raise HTTPException(status_code=409, detail="Documents cannot be changed in the current verification state.")

    case = _case_for_owner(db, authenticated.owner.id, lock=True)
    saved = save_document(document)
    storage_key, filename, content_type, size_bytes, sha256 = saved
    old_storage_key: str | None = None
    try:
        existing = db.scalar(
            select(VerificationDocument)
            .where(
                VerificationDocument.case_id == case.id,
                VerificationDocument.document_type == document_type,
            )
            .with_for_update()
        )
        if existing is None:
            existing = VerificationDocument(
                id=uuid4(), case_id=case.id, document_type=document_type,
                storage_key=storage_key, original_filename=filename,
                content_type=content_type, size_bytes=size_bytes, sha256=sha256,
            )
            db.add(existing)
        else:
            old_storage_key = existing.storage_key
            existing.storage_key = storage_key
            existing.original_filename = filename
            existing.content_type = content_type
            existing.size_bytes = size_bytes
            existing.sha256 = sha256
            existing.status = "uploaded"
            existing.reviewer_note = None
        if case.status in {"rejected", "needs_more_information"}:
            case.status = "unverified"
            authenticated.owner.verification_status = "unverified"
            case.reviewer_note = None
        db.commit()
    except Exception:
        db.rollback()
        delete_document(storage_key)
        raise
    if old_storage_key:
        delete_document(old_storage_key)
    db.refresh(existing)
    return _document_payload(existing)


@router.post("/submit")
def submit_verification(
    authenticated: AuthenticatedOwner = Depends(get_authenticated_owner),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    case = _case_for_owner(db, authenticated.owner.id, lock=True)
    documents = db.scalars(select(VerificationDocument).where(VerificationDocument.case_id == case.id)).all()
    document_types = {document.document_type for document in documents}
    if document_types != {"national_id", "business_permit"}:
        raise HTTPException(status_code=422, detail="Upload a National ID and business permit before submitting.")
    now = utc_now()
    case.status = "documents_submitted"
    case.submitted_at = now
    case.finalized_at = None
    case.retention_until = None
    case.reviewer_note = None
    authenticated.owner.verification_status = "documents_submitted"
    for document in documents:
        document.status = "uploaded"
        document.reviewer_note = None
    db.commit()
    return _case_payload(db, case)


@router.get("/reviewer/cases")
def list_review_cases(
    authenticated: AuthenticatedUser = Depends(get_authenticated_reviewer),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    cases = db.scalars(
        select(VerificationCase)
        .where(VerificationCase.status.in_(["documents_submitted", "under_review", "needs_more_information"]))
        .order_by(VerificationCase.submitted_at, VerificationCase.created_at)
    ).all()
    return {"items": [_case_payload(db, case) for case in cases]}


@router.get("/reviewer/cases/{case_id}")
def get_review_case(
    case_id: UUID,
    authenticated: AuthenticatedUser = Depends(get_authenticated_reviewer),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    case = db.get(VerificationCase, case_id)
    if case is None:
        raise HTTPException(status_code=404, detail="Verification case not found.")
    return _case_payload(db, case)


@router.get("/reviewer/cases/{case_id}/documents/{document_id}")
def download_review_document(
    case_id: UUID,
    document_id: UUID,
    authenticated: AuthenticatedUser = Depends(get_authenticated_reviewer),
    db: Session = Depends(get_db),
) -> FileResponse:
    document = db.scalar(
        select(VerificationDocument).where(
            VerificationDocument.id == document_id,
            VerificationDocument.case_id == case_id,
        )
    )
    if document is None:
        raise HTTPException(status_code=404, detail="Document not found.")
    return FileResponse(
        document_path(document.storage_key),
        media_type=document.content_type,
        filename=document.original_filename,
    )


@router.post("/reviewer/cases/{case_id}/decision")
def decide_review_case(
    case_id: UUID,
    payload: ReviewDecision,
    authenticated: AuthenticatedUser = Depends(get_authenticated_reviewer),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    case = db.scalar(select(VerificationCase).where(VerificationCase.id == case_id).with_for_update())
    if case is None:
        raise HTTPException(status_code=404, detail="Verification case not found.")
    documents = db.scalars(select(VerificationDocument).where(VerificationDocument.case_id == case.id)).all()
    if payload.decision == "approved" and {document.document_type for document in documents} != {"national_id", "business_permit"}:
        raise HTTPException(status_code=422, detail="Both required documents must be present before approval.")
    now = utc_now()
    status = "verified" if payload.decision == "approved" else payload.decision
    case.status = status
    case.reviewer_user_id = authenticated.user.id
    case.reviewer_note = payload.reason
    case.finalized_at = now if payload.decision in FINAL_DECISIONS else None
    case.retention_until = now + timedelta(hours=24) if payload.decision in FINAL_DECISIONS else None
    owner = db.scalar(select(Owner).where(Owner.id == case.owner_id).with_for_update())
    if owner is None:
        raise HTTPException(status_code=404, detail="Owner not found.")
    owner.verification_status = status
    if payload.decision == "approved":
        for document in documents:
            document.status = "approved"
    elif payload.decision == "rejected":
        for document in documents:
            document.status = "rejected"
    db.add(VerificationReview(
        case_id=case.id,
        reviewer_user_id=authenticated.user.id,
        decision=payload.decision,
        reason=payload.reason,
    ))
    db.commit()
    return _case_payload(db, case)
