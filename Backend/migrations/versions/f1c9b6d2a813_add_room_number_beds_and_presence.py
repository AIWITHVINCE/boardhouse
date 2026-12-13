"""Add room identifiers, bed capacity, and current tenant presence."""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "f1c9b6d2a813"
down_revision: Union[str, None] = "e2f4a6b8c0d1"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("rooms", sa.Column("room_number", sa.String(length=32), nullable=True))
    op.add_column("rooms", sa.Column("bed_count", sa.Integer(), nullable=True))
    op.create_check_constraint(
        "nonblank_room_number",
        "rooms",
        "room_number IS NULL OR btrim(room_number) <> ''",
    )
    op.create_check_constraint(
        "valid_bed_count",
        "rooms",
        "bed_count IS NULL OR bed_count BETWEEN 1 AND 100",
    )
    op.create_index(
        "uq_rooms_property_lower_room_number",
        "rooms",
        ["property_id", sa.text("lower(room_number)")],
        unique=True,
        postgresql_where=sa.text("room_number IS NOT NULL"),
    )
    op.add_column(
        "room_assignments",
        sa.Column(
            "presence_status",
            sa.String(length=24),
            nullable=False,
            server_default="unknown",
        ),
    )
    op.create_check_constraint(
        "valid_presence_status",
        "room_assignments",
        "presence_status IN ('unknown', 'at_property', 'away', 'at_home')",
    )


def downgrade() -> None:
    op.drop_constraint("valid_presence_status", "room_assignments", type_="check")
    op.drop_column("room_assignments", "presence_status")
    op.drop_index("uq_rooms_property_lower_room_number", table_name="rooms")
    op.drop_constraint("valid_bed_count", "rooms", type_="check")
    op.drop_constraint("nonblank_room_number", "rooms", type_="check")
    op.drop_column("rooms", "bed_count")
    op.drop_column("rooms", "room_number")
