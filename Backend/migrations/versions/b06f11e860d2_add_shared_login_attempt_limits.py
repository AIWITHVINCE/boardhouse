"""Add shared expiring login throttling records.

Revision ID: b06f11e860d2
Revises: 94ac7fe21b06
Create Date: 2026-10-24
"""

from alembic import op
import sqlalchemy as sa


revision = "b06f11e860d2"
down_revision = "94ac7fe21b06"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "login_attempts",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("key_type", sa.String(length=16), nullable=False),
        sa.Column("key_digest", sa.String(length=64), nullable=False),
        sa.Column("window_started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("failure_count", sa.Integer(), nullable=False),
        sa.Column("next_allowed_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("key_type IN ('account', 'source')", name="ck_login_attempts_valid_key_type"),
        sa.CheckConstraint("failure_count > 0", name="ck_login_attempts_positive_failure_count"),
        sa.PrimaryKeyConstraint("id", name="pk_login_attempts"),
        sa.UniqueConstraint("key_type", "key_digest", name="uq_login_attempts_key"),
    )
    op.create_index("ix_login_attempts_expires_at", "login_attempts", ["expires_at"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_login_attempts_expires_at", table_name="login_attempts")
    op.drop_table("login_attempts")
