"""Expand login limiter key type for registration-specific counters.

Revision ID: ea73c4d2b961
Revises: c4f7a1b8e902
Create Date: 2026-11-04
"""

from alembic import op
import sqlalchemy as sa


revision = "ea73c4d2b961"
down_revision = "c4f7a1b8e902"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.alter_column(
        "login_attempts",
        "key_type",
        existing_type=sa.String(length=16),
        type_=sa.String(length=32),
        existing_nullable=False,
    )


def downgrade() -> None:
    op.alter_column(
        "login_attempts",
        "key_type",
        existing_type=sa.String(length=32),
        type_=sa.String(length=16),
        existing_nullable=False,
    )
