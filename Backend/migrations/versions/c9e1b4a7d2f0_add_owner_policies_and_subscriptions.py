"""Add owner contact visibility, property policies, and subscription catalog.

Revision ID: c9e1b4a7d2f0
Revises: ea73c4d2b961
"""

from typing import Sequence, Union
from uuid import uuid4

from alembic import op
import sqlalchemy as sa


revision: str = "c9e1b4a7d2f0"
down_revision: Union[str, None] = "ea73c4d2b961"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


FREE_ID = "00000000-0000-0000-0000-000000000001"
PRO_ID = "00000000-0000-0000-0000-000000000002"
PREMIUM_ID = "00000000-0000-0000-0000-000000000003"


def upgrade() -> None:
    op.add_column("owners", sa.Column("phone_number", sa.String(length=16), nullable=True))
    op.add_column(
        "owners",
        sa.Column("phone_public", sa.Boolean(), server_default=sa.text("false"), nullable=False),
    )
    op.create_check_constraint(
        "valid_phone_number",
        "owners",
        r"phone_number IS NULL OR phone_number ~ '^\+[1-9][0-9]{1,14}$'",
    )
    op.create_check_constraint(
        "public_phone_requires_phone_number",
        "owners",
        "phone_public = false OR phone_number IS NOT NULL",
    )

    op.create_table(
        "property_policies",
        sa.Column("property_id", sa.Uuid(), nullable=False),
        sa.Column("curfew", sa.String(length=50), server_default="No curfew", nullable=False),
        sa.Column("gender_policy", sa.String(length=64), server_default="All genders", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["property_id"], ["properties.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("property_id"),
        sa.CheckConstraint(
            "curfew IN ('No curfew', '10:00 PM', '11:00 PM', '12:00 AM')",
            name="valid_curfew",
        ),
        sa.CheckConstraint(
            "gender_policy IN ('All genders', 'Men only', 'Women only', 'Separate rooms for men and women')",
            name="valid_gender_policy",
        ),
    )
    op.execute(
        sa.text(
            "INSERT INTO property_policies (property_id) "
            "SELECT id FROM properties"
        )
    )

    op.create_table(
        "subscription_plans",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("code", sa.String(length=32), nullable=False),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("tagline", sa.Text(), server_default="", nullable=False),
        sa.Column("monthly_price", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column("currency", sa.CHAR(length=3), server_default="PHP", nullable=False),
        sa.Column("max_properties", sa.Integer(), nullable=True),
        sa.Column("max_rooms", sa.Integer(), nullable=True),
        sa.Column("fair_use_note", sa.Text(), nullable=True),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("code", name="code"),
        sa.CheckConstraint("code IN ('free', 'pro', 'premium')", name="valid_code"),
        sa.CheckConstraint("btrim(name) <> ''", name="nonblank_name"),
        sa.CheckConstraint("monthly_price >= 0", name="nonnegative_monthly_price"),
        sa.CheckConstraint("currency = 'PHP'", name="supported_currency"),
        sa.CheckConstraint("max_properties IS NULL OR max_properties > 0", name="positive_property_limit"),
        sa.CheckConstraint("max_rooms IS NULL OR max_rooms > 0", name="positive_room_limit"),
    )
    op.create_table(
        "subscription_plan_features",
        sa.Column("plan_id", sa.Uuid(), nullable=False),
        sa.Column("feature_key", sa.String(length=64), nullable=False),
        sa.Column("feature_label", sa.Text(), nullable=False),
        sa.Column("sort_order", sa.Integer(), server_default="0", nullable=False),
        sa.ForeignKeyConstraint(["plan_id"], ["subscription_plans.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("plan_id", "feature_key"),
        sa.CheckConstraint("btrim(feature_key) <> ''", name="nonblank_feature_key"),
        sa.CheckConstraint("btrim(feature_label) <> ''", name="nonblank_feature_label"),
        sa.CheckConstraint("sort_order >= 0", name="nonnegative_sort_order"),
    )
    op.create_table(
        "subscriptions",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("owner_id", sa.Uuid(), nullable=False),
        sa.Column("plan_id", sa.Uuid(), nullable=False),
        sa.Column("status", sa.String(length=24), server_default="active", nullable=False),
        sa.Column("provider", sa.String(length=32), nullable=True),
        sa.Column("provider_subscription_id", sa.String(length=255), nullable=True),
        sa.Column("started_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("current_period_start", sa.DateTime(timezone=True), nullable=True),
        sa.Column("current_period_end", sa.DateTime(timezone=True), nullable=True),
        sa.Column("cancel_at_period_end", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("cancelled_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["owner_id"], ["owners.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["plan_id"], ["subscription_plans.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("provider_subscription_id", name="provider_subscription_id"),
        sa.CheckConstraint("status IN ('active', 'past_due', 'cancelled', 'expired')", name="valid_status"),
        sa.CheckConstraint(
            "current_period_end IS NULL OR current_period_start IS NULL OR current_period_end >= current_period_start",
            name="valid_period",
        ),
    )
    op.create_index("ix_subscriptions_owner_id", "subscriptions", ["owner_id"])
    op.create_index(
        "uq_subscriptions_current_owner",
        "subscriptions",
        ["owner_id"],
        unique=True,
        postgresql_where=sa.text("status IN ('active', 'past_due')"),
    )

    op.drop_constraint("valid_entity_type", "audit_events", type_="check")
    op.create_check_constraint(
        "valid_entity_type",
        "audit_events",
        "entity_type IN ("
        "'property', 'room', 'tenant', 'room_assignment', 'rent_charge', "
        "'rent_receipt', 'rent_receipt_reversal', 'income_entry', 'expense', "
        "'property_policy', 'subscription', 'owner')",
    )

    connection = op.get_bind()
    plans = [
        (FREE_ID, "free", "FREE", "Starter plan • Try Boardly", "0.00", 1, 5, None),
        (PRO_ID, "pro", "PRO", "Growth plan • Manage efficiently", "99.00", 1, 20, None),
        (PREMIUM_ID, "premium", "PREMIUM", "Business plan • Advanced insights", "199.00", None, None, "Unlimited rooms are subject to fair-use policy."),
    ]
    connection.execute(
        sa.text(
            "INSERT INTO subscription_plans "
            "(id, code, name, tagline, monthly_price, currency, max_properties, max_rooms, fair_use_note) "
            "VALUES (:id, :code, :name, :tagline, :price, 'PHP', :max_properties, :max_rooms, :fair_use_note)"
        ),
        [
            {
                "id": plan_id,
                "code": code,
                "name": name,
                "tagline": tagline,
                "price": price,
                "max_properties": max_properties,
                "max_rooms": max_rooms,
                "fair_use_note": fair_use_note,
            }
            for plan_id, code, name, tagline, price, max_properties, max_rooms, fair_use_note in plans
        ],
    )
    features = {
        FREE_ID: ["1 property", "Up to 5 rooms", "Basic tenant records", "Room occupancy status", "Basic rent payment recording", "Basic dashboard", "No advanced financial reports", "No expense analytics"],
        PRO_ID: ["1 property", "Up to 20 rooms", "Full tenant management", "Complete rent payment history", "Expense tracking", "Overdue payment monitoring", "Monthly income and expense reports", "Payment reminders", "Downloadable reports"],
        PREMIUM_ID: ["Multiple properties", "Unlimited rooms (fair-use policy)", "Everything in Pro", "Advanced financial dashboard", "Profit and performance analysis", "Vacancy insights", "AI business assistant", "AI listing generator", "Advanced reports", "Priority customer support"],
    }
    connection.execute(
        sa.text(
            "INSERT INTO subscription_plan_features (plan_id, feature_key, feature_label, sort_order) "
            "VALUES (:plan_id, :feature_key, :feature_label, :sort_order)"
        ),
        [
            {"plan_id": plan_id, "feature_key": f"feature_{index + 1}", "feature_label": label, "sort_order": index}
            for plan_id, labels in features.items()
            for index, label in enumerate(labels)
        ],
    )
    owner_ids = connection.execute(sa.text("SELECT id FROM owners")).scalars().all()
    if owner_ids:
        connection.execute(
            sa.text(
                "INSERT INTO subscriptions (id, owner_id, plan_id, status) "
                "VALUES (:id, :owner_id, :plan_id, 'active')"
            ),
            [
                {"id": str(uuid4()), "owner_id": owner_id, "plan_id": FREE_ID}
                for owner_id in owner_ids
            ],
        )


def downgrade() -> None:
    op.drop_constraint("valid_entity_type", "audit_events", type_="check")
    op.create_check_constraint(
        "valid_entity_type",
        "audit_events",
        "entity_type IN ("
        "'property', 'room', 'tenant', 'room_assignment', 'rent_charge', "
        "'rent_receipt', 'rent_receipt_reversal', 'income_entry', 'expense', "
        "'property_policy', 'subscription')",
    )
    op.drop_index("uq_subscriptions_current_owner", table_name="subscriptions")
    op.drop_index("ix_subscriptions_owner_id", table_name="subscriptions")
    op.drop_table("subscriptions")
    op.drop_table("subscription_plan_features")
    op.drop_table("subscription_plans")
    op.drop_table("property_policies")
    op.drop_constraint("public_phone_requires_phone_number", "owners", type_="check")
    op.drop_constraint("valid_phone_number", "owners", type_="check")
    op.drop_column("owners", "phone_public")
    op.drop_column("owners", "phone_number")
