"""Add invitation-only owner enrollment and isolated registration limits.

Revision ID: a71c4e9d2b30
Revises: f4d2a7c91b60
Create Date: 2026-10-28
"""

from alembic import op
import sqlalchemy as sa


revision = "a71c4e9d2b30"
down_revision = "f4d2a7c91b60"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "owner_invitations",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("email", sa.String(length=320), nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("consumed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("consumed_by_user_id", sa.Uuid(), nullable=True),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("email = lower(btrim(email))", name="normalized_email"),
        sa.CheckConstraint("expires_at > created_at", name="valid_expiry"),
        sa.CheckConstraint(
            "(consumed_at IS NULL AND consumed_by_user_id IS NULL) OR "
            "(consumed_at IS NOT NULL AND consumed_by_user_id IS NOT NULL)",
            name="consumption_has_user",
        ),
        sa.CheckConstraint(
            "revoked_at IS NULL OR consumed_at IS NULL",
            name="not_revoked_and_consumed",
        ),
        sa.ForeignKeyConstraint(["consumed_by_user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id", name="pk_owner_invitations"),
        sa.UniqueConstraint("token_hash", name="uq_owner_invitations_token_hash"),
    )
    op.create_index(
        "ix_owner_invitations_retention",
        "owner_invitations",
        ["expires_at", "consumed_at", "revoked_at"],
    )
    op.drop_constraint("ck_login_attempts_valid_key_type", "login_attempts", type_="check")
    op.create_check_constraint(
        "valid_key_type",
        "login_attempts",
        "key_type IN ('account', 'source', 'registration_account', 'registration_source')",
    )


def downgrade() -> None:
    op.drop_constraint("ck_login_attempts_valid_key_type", "login_attempts", type_="check")
    op.create_check_constraint(
        "valid_key_type",
        "login_attempts",
        "key_type IN ('account', 'source')",
    )
    op.drop_index("ix_owner_invitations_retention", table_name="owner_invitations")
    op.drop_table("owner_invitations")
