"""Add confirmed account closure review state and privacy reviewer role.

Revision ID: d1a4c8e7f209
Revises: c6d4e1a92b73
Create Date: 2026-11-25
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "d1a4c8e7f209"
down_revision: Union[str, None] = "c6d4e1a92b73"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.drop_constraint("ck_users_valid_platform_role", "users", type_="check")
    op.create_check_constraint(
        "valid_platform_role",
        "users",
        "platform_role IN ('owner', 'renter', 'verification_reviewer', "
        "'verification_admin', 'privacy_reviewer')",
    )
    op.drop_constraint(
        "ck_account_closure_requests_valid_status",
        "account_closure_requests",
        type_="check",
    )
    op.create_check_constraint(
        "valid_status",
        "account_closure_requests",
        "status IN ('pending', 'withdrawn', 'confirmed', 'under_review', 'completed')",
    )
    op.add_column(
        "account_closure_requests",
        sa.Column("confirmed_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "account_closure_requests",
        sa.Column("reviewer_user_id", sa.Uuid(), nullable=True),
    )
    op.create_foreign_key(
        "fk_account_closure_requests_reviewer_user_id_users",
        "account_closure_requests",
        "users",
        ["reviewer_user_id"],
        ["id"],
    )


def downgrade() -> None:
    connection = op.get_bind()
    has_privacy_reviewers = connection.execute(
        sa.text("SELECT EXISTS (SELECT 1 FROM users WHERE platform_role = 'privacy_reviewer')")
    ).scalar_one()
    has_confirmed_requests = connection.execute(
        sa.text(
            "SELECT EXISTS (SELECT 1 FROM account_closure_requests "
            "WHERE status IN ('confirmed', 'under_review'))"
        )
    ).scalar_one()
    if has_privacy_reviewers or has_confirmed_requests:
        raise RuntimeError("Cannot downgrade while privacy review data is active.")
    op.drop_constraint(
        "fk_account_closure_requests_reviewer_user_id_users",
        "account_closure_requests",
        type_="foreignkey",
    )
    op.drop_column("account_closure_requests", "reviewer_user_id")
    op.drop_column("account_closure_requests", "confirmed_at")
    op.drop_constraint(
        "ck_account_closure_requests_valid_status",
        "account_closure_requests",
        type_="check",
    )
    op.create_check_constraint(
        "valid_status",
        "account_closure_requests",
        "status IN ('pending', 'withdrawn', 'completed')",
    )
    op.drop_constraint("ck_users_valid_platform_role", "users", type_="check")
    op.create_check_constraint(
        "valid_platform_role",
        "users",
        "platform_role IN ('owner', 'renter', 'verification_reviewer', 'verification_admin')",
    )
