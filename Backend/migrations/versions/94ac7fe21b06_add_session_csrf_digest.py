"""Add session-bound CSRF token digests.

Revision ID: 94ac7fe21b06
Revises: 33b8bb2a2161
Create Date: 2026-10-24
"""

from alembic import op
import sqlalchemy as sa


revision = "94ac7fe21b06"
down_revision = "33b8bb2a2161"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("sessions", sa.Column("csrf_token_hash", sa.String(length=64), nullable=True))


def downgrade() -> None:
    op.drop_column("sessions", "csrf_token_hash")
