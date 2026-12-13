"""Add owner verification status for private/public access separation.

Revision ID: c4f7a1b8e902
Revises: a71c4e9d2b30
Create Date: 2026-11-04
"""

from alembic import op
import sqlalchemy as sa


revision = "c4f7a1b8e902"
down_revision = "a71c4e9d2b30"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column(
            "platform_role",
            sa.String(length=32),
            server_default="owner",
            nullable=False,
        ),
    )
    op.create_check_constraint(
        "valid_platform_role",
        "users",
        "platform_role IN ('owner', 'verification_reviewer', 'verification_admin')",
    )
    op.add_column(
        "owners",
        sa.Column(
            "verification_status",
            sa.String(length=32),
            server_default="unverified",
            nullable=False,
        ),
    )
    op.create_check_constraint(
        "valid_verification_status",
        "owners",
        "verification_status IN ('unverified', 'documents_submitted', "
        "'under_review', 'needs_more_information', 'verified', 'rejected', "
        "'suspended')",
    )
    op.create_table(
        "verification_cases",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("owner_id", sa.Uuid(), nullable=False),
        sa.Column("status", sa.String(length=32), server_default="unverified", nullable=False),
        sa.Column("reviewer_user_id", sa.Uuid(), nullable=True),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("finalized_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("retention_until", sa.DateTime(timezone=True), nullable=True),
        sa.Column("reviewer_note", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint(
            "status IN ('unverified', 'documents_submitted', 'under_review', "
            "'needs_more_information', 'verified', 'rejected', 'suspended')",
            name="valid_status",
        ),
        sa.ForeignKeyConstraint(["owner_id"], ["owners.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["reviewer_user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id", name="pk_verification_cases"),
        sa.UniqueConstraint("owner_id", name="uq_verification_cases_owner_id"),
    )
    op.create_index("ix_verification_cases_status", "verification_cases", ["status"])
    op.create_table(
        "verification_documents",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("case_id", sa.Uuid(), nullable=False),
        sa.Column("document_type", sa.String(length=32), nullable=False),
        sa.Column("status", sa.String(length=16), server_default="uploaded", nullable=False),
        sa.Column("storage_key", sa.String(length=128), nullable=False),
        sa.Column("original_filename", sa.String(length=255), nullable=False),
        sa.Column("content_type", sa.String(length=100), nullable=False),
        sa.Column("size_bytes", sa.Integer(), nullable=False),
        sa.Column("sha256", sa.String(length=64), nullable=False),
        sa.Column("reviewer_note", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint(
            "document_type IN ('national_id', 'business_permit')",
            name="valid_document_type",
        ),
        sa.CheckConstraint(
            "status IN ('uploaded', 'approved', 'rejected')",
            name="valid_status",
        ),
        sa.ForeignKeyConstraint(["case_id"], ["verification_cases.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name="pk_verification_documents"),
        sa.UniqueConstraint("case_id", "document_type", name="uq_verification_documents_case_type"),
    )
    op.create_index("ix_verification_documents_retention", "verification_documents", ["created_at"])
    op.create_table(
        "verification_reviews",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("case_id", sa.Uuid(), nullable=False),
        sa.Column("reviewer_user_id", sa.Uuid(), nullable=False),
        sa.Column("decision", sa.String(length=32), nullable=False),
        sa.Column("reason", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint(
            "decision IN ('approved', 'rejected', 'needs_more_information', 'suspended')",
            name="valid_decision",
        ),
        sa.CheckConstraint("btrim(reason) <> ''", name="nonblank_reason"),
        sa.ForeignKeyConstraint(["case_id"], ["verification_cases.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["reviewer_user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id", name="pk_verification_reviews"),
    )
    op.create_index("ix_verification_reviews_case", "verification_reviews", ["case_id", "created_at"])


def downgrade() -> None:
    op.drop_index("ix_verification_reviews_case", table_name="verification_reviews")
    op.drop_table("verification_reviews")
    op.drop_index("ix_verification_documents_retention", table_name="verification_documents")
    op.drop_table("verification_documents")
    op.drop_index("ix_verification_cases_status", table_name="verification_cases")
    op.drop_table("verification_cases")
    op.drop_constraint("ck_owners_valid_verification_status", "owners", type_="check")
    op.drop_column("owners", "verification_status")
    op.drop_constraint("ck_users_valid_platform_role", "users", type_="check")
    op.drop_column("users", "platform_role")
