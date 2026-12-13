"""Add normalized property and room amenity associations.

Revision ID: f4d2a7c91b60
Revises: d812c7a4e3f1
Create Date: 2026-10-24
"""

from alembic import op
import sqlalchemy as sa


revision = "f4d2a7c91b60"
down_revision = "d812c7a4e3f1"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "property_amenities",
        sa.Column("property_id", sa.Uuid(), nullable=False),
        sa.Column("amenity_key", sa.String(length=64), nullable=False),
        sa.Column("owner_id", sa.Uuid(), nullable=False),
        sa.CheckConstraint(
            "amenity_key IN ('cctv', 'wifi', 'laundry_area', 'kitchen_access', "
            "'parking', 'study_area', 'water_24_7', 'generator')",
            name="ck_property_amenities_valid_amenity_key",
        ),
        sa.ForeignKeyConstraint(
            ["property_id", "owner_id"],
            ["properties.id", "properties.owner_id"],
            name="fk_property_amenities_property_owner",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint(
            "property_id", "amenity_key", name="pk_property_amenities"
        ),
    )
    op.create_table(
        "room_amenities",
        sa.Column("room_id", sa.Uuid(), nullable=False),
        sa.Column("amenity_key", sa.String(length=64), nullable=False),
        sa.Column("owner_id", sa.Uuid(), nullable=False),
        sa.CheckConstraint(
            "amenity_key IN ('wifi', 'air_conditioning', 'private_bathroom', "
            "'study_desk', 'wardrobe', 'window')",
            name="ck_room_amenities_valid_amenity_key",
        ),
        sa.ForeignKeyConstraint(
            ["room_id", "owner_id"],
            ["rooms.id", "rooms.owner_id"],
            name="fk_room_amenities_room_owner",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("room_id", "amenity_key", name="pk_room_amenities"),
    )


def downgrade() -> None:
    op.drop_table("room_amenities")
    op.drop_table("property_amenities")
