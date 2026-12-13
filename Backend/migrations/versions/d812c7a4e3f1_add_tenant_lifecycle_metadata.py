"""Add owner notice acknowledgment and tenant lifecycle timestamps.

Revision ID: d812c7a4e3f1
Revises: b06f11e860d2
Create Date: 2026-10-24
"""

from alembic import op
import sqlalchemy as sa


revision = "d812c7a4e3f1"
down_revision = "b06f11e860d2"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "tenants",
        sa.Column("privacy_notice_acknowledged_at", sa.DateTime(timezone=True)),
    )
    op.add_column("tenants", sa.Column("archived_at", sa.DateTime(timezone=True)))
    op.add_column("tenants", sa.Column("anonymized_at", sa.DateTime(timezone=True)))
    op.create_check_constraint(
        "ck_tenants_anonymized_profile",
        "tenants",
        "anonymized_at IS NULL OR "
        "(archived_at IS NOT NULL AND phone_number IS NULL "
        "AND full_name = 'Former tenant')",
    )


def downgrade() -> None:
    op.drop_constraint("ck_tenants_anonymized_profile", "tenants", type_="check")
    op.drop_column("tenants", "anonymized_at")
    op.drop_column("tenants", "archived_at")
    op.drop_column("tenants", "privacy_notice_acknowledged_at")
