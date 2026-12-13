"""Link renter accounts to move-ins and record renter presence notice."""

from alembic import op
import sqlalchemy as sa


revision = "a8d41c6e2f70"
down_revision = "b57e3d91a240"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("tenants", sa.Column("renter_user_id", sa.Uuid(), nullable=True))
    op.add_column(
        "tenants",
        sa.Column("renter_presence_notice_acknowledged_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_foreign_key(
        "fk_tenants_renter_user", "tenants", "users", ["renter_user_id"], ["id"], ondelete="SET NULL"
    )
    op.create_unique_constraint(
        "uq_tenants_owner_renter_user", "tenants", ["owner_id", "renter_user_id"]
    )
    op.add_column("stay_requests", sa.Column("assignment_id", sa.Uuid(), nullable=True))
    op.add_column("stay_requests", sa.Column("moved_in_at", sa.DateTime(timezone=True), nullable=True))
    op.drop_index("uq_stay_requests_active_renter_room", table_name="stay_requests")
    op.create_index(
        "uq_stay_requests_active_renter_room",
        "stay_requests",
        ["renter_user_id", "room_id"],
        unique=True,
        postgresql_where=sa.text("status = 'pending' OR (status = 'accepted' AND moved_in_at IS NULL)"),
    )
    op.create_foreign_key(
        "fk_stay_requests_assignment_owner",
        "stay_requests",
        "room_assignments",
        ["assignment_id", "owner_id"],
        ["id", "owner_id"],
    )
    op.create_unique_constraint("uq_stay_requests_assignment", "stay_requests", ["assignment_id"])


def downgrade() -> None:
    op.drop_constraint("uq_stay_requests_assignment", "stay_requests", type_="unique")
    op.drop_constraint("fk_stay_requests_assignment_owner", "stay_requests", type_="foreignkey")
    op.drop_index("uq_stay_requests_active_renter_room", table_name="stay_requests")
    op.create_index(
        "uq_stay_requests_active_renter_room",
        "stay_requests",
        ["renter_user_id", "room_id"],
        unique=True,
        postgresql_where=sa.text("status IN ('pending', 'accepted')"),
    )
    op.drop_column("stay_requests", "moved_in_at")
    op.drop_column("stay_requests", "assignment_id")
    op.drop_constraint("uq_tenants_owner_renter_user", "tenants", type_="unique")
    op.drop_constraint("fk_tenants_renter_user", "tenants", type_="foreignkey")
    op.drop_column("tenants", "renter_presence_notice_acknowledged_at")
    op.drop_column("tenants", "renter_user_id")
