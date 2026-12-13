"""Add image storage keys to owner properties and rooms."""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "e2f4a6b8c0d1"
down_revision: Union[str, None] = "d1a4c8e7f209"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("properties", sa.Column("image_storage_key", sa.String(length=36), nullable=True))
    op.add_column("rooms", sa.Column("image_storage_key", sa.String(length=36), nullable=True))


def downgrade() -> None:
    op.drop_column("rooms", "image_storage_key")
    op.drop_column("properties", "image_storage_key")
