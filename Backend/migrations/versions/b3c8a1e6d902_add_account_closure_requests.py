"""Add reversible closure requests and password reset tokens.

Revision ID: b3c8a1e6d902
Revises: f1a2b3c4d5e6
Create Date: 2026-11-25
"""

from alembic import op
import sqlalchemy as sa


revision = "b3c8a1e6d902"
down_revision = "f1a2b3c4d5e6"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.drop_constraint("ck_login_attempts_valid_key_type", "login_attempts", type_="check")
    op.create_check_constraint(
        "valid_key_type",
        "login_attempts",
        "key_type IN ('account', 'source', 'registration_account', 'registration_source', "
        "'password_reset_account', 'password_reset_source')",
    )
    op.create_table(
        "account_closure_requests",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("status", sa.String(length=16), server_default="pending", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("status IN ('pending', 'withdrawn', 'completed')", name="ck_account_closure_requests_valid_status"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "uq_account_closure_requests_pending_user",
        "account_closure_requests",
        ["user_id"],
        unique=True,
        postgresql_where=sa.text("status = 'pending'"),
    )
    op.create_index(
        "ix_account_closure_requests_status_created",
        "account_closure_requests",
        ["status", "created_at"],
        unique=False,
    )
    op.create_table(
        "password_reset_tokens",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("consumed_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("expires_at > created_at", name="ck_password_reset_tokens_valid_expiry"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("token_hash", name="uq_password_reset_tokens_token_hash"),
    )
    op.create_index("ix_password_reset_tokens_user_id", "password_reset_tokens", ["user_id"], unique=False)
    op.create_index("ix_password_reset_tokens_expires_at", "password_reset_tokens", ["expires_at"], unique=False)


def downgrade() -> None:
    op.execute(
        "DELETE FROM login_attempts WHERE key_type IN "
        "('password_reset_account', 'password_reset_source')"
    )
    op.drop_index("ix_password_reset_tokens_expires_at", table_name="password_reset_tokens")
    op.drop_index("ix_password_reset_tokens_user_id", table_name="password_reset_tokens")
    op.drop_table("password_reset_tokens")
    op.drop_index("ix_account_closure_requests_status_created", table_name="account_closure_requests")
    op.drop_index("uq_account_closure_requests_pending_user", table_name="account_closure_requests")
    op.drop_table("account_closure_requests")
    op.drop_constraint("ck_login_attempts_valid_key_type", "login_attempts", type_="check")
    op.create_check_constraint(
        "valid_key_type",
        "login_attempts",
        "key_type IN ('account', 'source', 'registration_account', 'registration_source')",
    )
