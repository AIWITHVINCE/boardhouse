"""Add renter accounts and owner-scoped stay requests.

Revision ID: f1a2b3c4d5e6
Revises: c9e1b4a7d2f0
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "f1a2b3c4d5e6"
down_revision: Union[str, None] = "c9e1b4a7d2f0"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.drop_constraint("valid_platform_role", "users", type_="check")
    op.create_check_constraint(
        "valid_platform_role",
        "users",
        "platform_role IN ('owner', 'renter', 'verification_reviewer', 'verification_admin')",
    )
    op.create_table(
        "stay_requests",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("renter_user_id", sa.Uuid(), nullable=False),
        sa.Column("owner_id", sa.Uuid(), nullable=False),
        sa.Column("property_id", sa.Uuid(), nullable=False),
        sa.Column("room_id", sa.Uuid(), nullable=False),
        sa.Column("renter_name", sa.Text(), nullable=False),
        sa.Column("renter_phone", sa.String(length=16), nullable=False),
        sa.Column("message", sa.Text(), nullable=True),
        sa.Column("status", sa.String(length=16), server_default="pending", nullable=False),
        sa.Column("owner_response", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["renter_user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["owner_id"], ["owners.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(
            ["property_id", "owner_id"],
            ["properties.id", "properties.owner_id"],
            name="fk_stay_requests_property_owner",
        ),
        sa.ForeignKeyConstraint(
            ["room_id", "owner_id"],
            ["rooms.id", "rooms.owner_id"],
            name="fk_stay_requests_room_owner",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.CheckConstraint(
            "status IN ('pending', 'accepted', 'declined', 'cancelled')",
            name="valid_stay_request_status",
        ),
        sa.CheckConstraint(
            "length(btrim(renter_name)) BETWEEN 1 AND 200",
            name="valid_stay_request_name",
        ),
        sa.CheckConstraint(
            "renter_name !~ '[[:cntrl:]]'",
            name="stay_request_name_without_control_characters",
        ),
        sa.CheckConstraint(
            "renter_phone ~ '^\\+[1-9][0-9]{1,14}$'",
            name="valid_stay_request_phone",
        ),
        sa.CheckConstraint(
            "message IS NULL OR length(message) <= 2000",
            name="valid_stay_request_message_length",
        ),
    )
    op.create_index("ix_stay_requests_owner_status", "stay_requests", ["owner_id", "status", "created_at"])
    op.create_index("ix_stay_requests_renter_created", "stay_requests", ["renter_user_id", "created_at"])
    op.create_index(
        "uq_stay_requests_active_renter_room",
        "stay_requests",
        ["renter_user_id", "room_id"],
        unique=True,
        postgresql_where=sa.text("status IN ('pending', 'accepted')"),
    )


def downgrade() -> None:
    op.drop_index("uq_stay_requests_active_renter_room", table_name="stay_requests")
    op.drop_index("ix_stay_requests_renter_created", table_name="stay_requests")
    op.drop_index("ix_stay_requests_owner_status", table_name="stay_requests")
    op.drop_table("stay_requests")
    op.drop_constraint("valid_platform_role", "users", type_="check")
    op.create_check_constraint(
        "valid_platform_role",
        "users",
        "platform_role IN ('owner', 'verification_reviewer', 'verification_admin')",
    )
