"""Set finalized verification document retention to 24 hours.

Revision ID: c6d4e1a92b73
Revises: b3c8a1e6d902
Create Date: 2026-11-25
"""

from typing import Sequence, Union

from alembic import op


revision: str = "c6d4e1a92b73"
down_revision: Union[str, None] = "b3c8a1e6d902"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        """
        UPDATE verification_cases
        SET retention_until = finalized_at + INTERVAL '24 hours'
        WHERE finalized_at IS NOT NULL
          AND retention_until IS NOT NULL
          AND status IN ('verified', 'rejected', 'suspended')
        """
    )


def downgrade() -> None:
    op.execute(
        """
        UPDATE verification_cases
        SET retention_until = finalized_at + INTERVAL '30 days'
        WHERE finalized_at IS NOT NULL
          AND retention_until IS NOT NULL
          AND status IN ('verified', 'rejected', 'suspended')
        """
    )
