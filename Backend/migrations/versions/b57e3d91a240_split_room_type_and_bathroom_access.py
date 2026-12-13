"""Derive occupancy type from beds; store room style and bathroom separately."""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "b57e3d91a240"
down_revision: Union[str, None] = "f1c9b6d2a813"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("rooms", sa.Column("room_style", sa.String(length=16), nullable=True))
    op.add_column("rooms", sa.Column("bathroom_access", sa.String(length=16), nullable=True))
    op.execute(
        "UPDATE rooms SET "
        "room_style = CASE WHEN room_type = 'studio' THEN 'studio' ELSE 'standard' END, "
        "bathroom_access = CASE WHEN room_type = 'private-bath' THEN 'private' ELSE 'shared' END, "
        "room_type = CASE WHEN bed_count > 1 THEN 'shared' ELSE 'single' END"
    )
    op.alter_column("rooms", "room_style", nullable=False, server_default="standard")
    op.alter_column("rooms", "bathroom_access", nullable=False, server_default="shared")
    op.drop_constraint(op.f("ck_rooms_valid_room_type"), "rooms", type_="check")
    op.create_check_constraint(op.f("ck_rooms_valid_room_type"), "rooms", "room_type IN ('single', 'shared')")
    op.create_check_constraint(
        op.f("ck_rooms_bed_count_matches_room_type"),
        "rooms",
        "bed_count IS NULL OR (bed_count = 1 AND room_type = 'single') OR "
        "(bed_count > 1 AND room_type = 'shared')",
    )
    op.create_check_constraint(op.f("ck_rooms_valid_room_style"), "rooms", "room_style IN ('standard', 'studio')")
    op.create_check_constraint(op.f("ck_rooms_valid_bathroom_access"), "rooms", "bathroom_access IN ('shared', 'private')")


def downgrade() -> None:
    op.drop_constraint(op.f("ck_rooms_valid_bathroom_access"), "rooms", type_="check")
    op.drop_constraint(op.f("ck_rooms_valid_room_style"), "rooms", type_="check")
    op.drop_constraint(op.f("ck_rooms_bed_count_matches_room_type"), "rooms", type_="check")
    op.drop_constraint(op.f("ck_rooms_valid_room_type"), "rooms", type_="check")
    op.execute(
        "UPDATE rooms SET room_type = CASE "
        "WHEN room_style = 'studio' THEN 'studio' "
        "WHEN bathroom_access = 'private' AND room_type = 'single' THEN 'private-bath' "
        "ELSE room_type END"
    )
    op.create_check_constraint(
        op.f("ck_rooms_valid_room_type"),
        "rooms",
        "room_type IN ('single', 'shared', 'private-bath', 'studio')",
    )
    op.drop_column("rooms", "bathroom_access")
    op.drop_column("rooms", "room_style")
