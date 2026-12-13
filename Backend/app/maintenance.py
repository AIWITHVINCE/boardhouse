from __future__ import annotations

import argparse
import logging
import re
import secrets
from datetime import timedelta
from datetime import datetime, timezone

from sqlalchemy import delete, func, or_
from sqlalchemy import select

from app.core.rate_limit import cleanup_login_attempts
from app.core.security import revoke_user_sessions, token_digest, utc_now
from app.db.models import (
    BoardlySession,
    OwnerInvitation,
    PasswordResetToken,
    AccountClosureRequest,
    StayRequest,
    User,
    VerificationCase,
    VerificationDocument,
)
from app.db.session import get_session_factory


logger = logging.getLogger("boardly.maintenance")


def cleanup_expired_security_records() -> tuple[int, int]:
    now = datetime.now(timezone.utc)
    with get_session_factory()() as db:
        deleted_limits = cleanup_login_attempts(db, now)
        deleted_sessions = db.execute(
            delete(BoardlySession).where(
                or_(
                    BoardlySession.idle_expires_at <= now,
                    BoardlySession.absolute_expires_at <= now,
                    BoardlySession.revoked_at.is_not(None),
                )
            )
        ).rowcount or 0
        deleted_reset_tokens = db.execute(
            delete(PasswordResetToken).where(PasswordResetToken.expires_at <= now)
        ).rowcount or 0
        db.commit()
    logger.info(
        "security_record_cleanup",
        extra={
            "event_category": "maintenance",
            "outcome": "success",
            "expired_limit_records": deleted_limits,
            "expired_sessions": deleted_sessions,
            "expired_password_reset_tokens": deleted_reset_tokens,
        },
    )
    return deleted_limits, deleted_sessions


def issue_owner_invitation(email: str) -> str:
    normalized = email.strip().lower()
    if len(normalized) > 320 or not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", normalized):
        raise ValueError("Provide a valid owner email address.")
    raw_token = secrets.token_urlsafe(32)
    now = utc_now()
    invitation = OwnerInvitation(
        email=normalized,
        token_hash=token_digest(raw_token),
        created_at=now,
        expires_at=now + timedelta(hours=24),
    )
    with get_session_factory()() as db:
        db.add(invitation)
        db.commit()
    # The raw value exists only for this return and one-time CLI display.
    return raw_token


def revoke_owner_invitations(email: str) -> int:
    normalized = email.strip().lower()
    now = utc_now()
    with get_session_factory()() as db:
        rows = db.scalars(
            select(OwnerInvitation).where(
                OwnerInvitation.email == normalized,
                OwnerInvitation.consumed_at.is_(None),
                OwnerInvitation.revoked_at.is_(None),
                OwnerInvitation.expires_at > now,
            ).with_for_update()
        ).all()
        for row in rows:
            row.revoked_at = now
        db.commit()
        return len(rows)


def cleanup_owner_invitations(now: datetime | None = None) -> int:
    current_time = now or utc_now()
    cutoff = current_time - timedelta(days=90)
    with get_session_factory()() as db:
        result = db.execute(
            delete(OwnerInvitation).where(
                func.coalesce(
                    OwnerInvitation.consumed_at,
                    OwnerInvitation.revoked_at,
                    OwnerInvitation.expires_at,
                ) <= cutoff
            )
        )
        db.commit()
        return result.rowcount or 0


def grant_privacy_reviewer(email: str) -> None:
    normalized = email.strip().lower()
    if len(normalized) > 320 or not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", normalized):
        raise ValueError("Provide a valid privacy reviewer email address.")
    with get_session_factory()() as db:
        user = db.scalar(select(User).where(User.email == normalized).with_for_update())
        if user is None or user.platform_role != "renter" or user.account_state != "active":
            raise ValueError("The email must belong to an active renter account.")
        has_requests = db.scalar(
            select(StayRequest.id).where(StayRequest.renter_user_id == user.id).limit(1)
        ) is not None
        has_closure_request = db.scalar(
            select(AccountClosureRequest.id).where(AccountClosureRequest.user_id == user.id).limit(1)
        ) is not None
        if has_requests or has_closure_request:
            raise ValueError("The renter account must have no stay requests or closure history.")
        user.platform_role = "privacy_reviewer"
        revoke_user_sessions(db, user.id)
        db.commit()
        reviewer_id = str(user.id)
    logger.info(
        "privacy_reviewer_role_granted",
        extra={"event_category": "maintenance", "outcome": "success", "reviewer_id": reviewer_id},
    )


def revoke_privacy_reviewer(email: str) -> None:
    normalized = email.strip().lower()
    if len(normalized) > 320 or not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", normalized):
        raise ValueError("Provide a valid privacy reviewer email address.")
    with get_session_factory()() as db:
        user = db.scalar(select(User).where(User.email == normalized).with_for_update())
        if user is None or user.platform_role != "privacy_reviewer":
            raise ValueError("The email must belong to a privacy reviewer account.")
        user.platform_role = "renter"
        revoke_user_sessions(db, user.id)
        db.commit()
        reviewer_id = str(user.id)
    logger.info(
        "privacy_reviewer_role_revoked",
        extra={"event_category": "maintenance", "outcome": "success", "reviewer_id": reviewer_id},
    )


def cleanup_expired_verification_documents(now: datetime | None = None) -> int:
    current_time = now or utc_now()
    from app.core.verification_storage import delete_document

    deleted_documents = 0
    with get_session_factory()() as db:
        case_ids = db.scalars(
            select(VerificationCase.id)
            .where(
                VerificationCase.retention_until.is_not(None),
                VerificationCase.retention_until <= current_time,
            )
            .order_by(VerificationCase.retention_until, VerificationCase.id)
        ).all()

        for case_id in case_ids:
            case = db.scalar(
                select(VerificationCase)
                .where(
                    VerificationCase.id == case_id,
                    VerificationCase.retention_until.is_not(None),
                    VerificationCase.retention_until <= current_time,
                )
                .with_for_update()
            )
            if case is None:
                continue

            documents = db.scalars(
                select(VerificationDocument).where(VerificationDocument.case_id == case.id)
            ).all()
            try:
                for document in documents:
                    delete_document(document.storage_key)
            except OSError as error:
                db.rollback()
                logger.warning(
                    "verification_document_cleanup_deferred",
                    extra={
                        "event_category": "maintenance",
                        "outcome": "deferred",
                        "case_id": str(case_id),
                        "error_type": type(error).__name__,
                    },
                )
                continue

            db.delete(case)
            db.commit()
            deleted_documents += len(documents)
    return deleted_documents


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Boardly security-record maintenance")
    parser.add_argument(
        "command",
        choices=[
            "cleanup-security-records",
            "issue-owner-invitation",
            "revoke-owner-invitations",
            "cleanup-owner-invitations",
            "cleanup-verification-documents",
            "grant-privacy-reviewer",
            "revoke-privacy-reviewer",
        ],
    )
    parser.add_argument("--email")
    args = parser.parse_args()
    if args.command == "cleanup-security-records":
        cleanup_expired_security_records()
    elif args.command == "issue-owner-invitation":
        if not args.email:
            parser.error("--email is required")
        print(issue_owner_invitation(args.email))
    elif args.command == "grant-privacy-reviewer":
        if not args.email:
            parser.error("--email is required")
        grant_privacy_reviewer(args.email)
        print("Privacy reviewer access granted.")
    elif args.command == "revoke-privacy-reviewer":
        if not args.email:
            parser.error("--email is required")
        revoke_privacy_reviewer(args.email)
        print("Privacy reviewer access revoked.")
    elif args.command == "revoke-owner-invitations":
        if not args.email:
            parser.error("--email is required")
        print(revoke_owner_invitations(args.email))
    else:
        if args.command == "cleanup-owner-invitations":
            print(cleanup_owner_invitations())
        else:
            print(cleanup_expired_verification_documents())
