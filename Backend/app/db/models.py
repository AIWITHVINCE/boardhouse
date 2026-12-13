from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from uuid import UUID, uuid4

from sqlalchemy import (
    CHAR,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    Uuid,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )


class User(TimestampMixin, Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint("email = lower(btrim(email))", name="normalized_email"),
        CheckConstraint(
            "platform_role IN ('owner', 'renter', 'verification_reviewer', 'verification_admin', 'privacy_reviewer')",
            name="valid_platform_role",
        ),
        UniqueConstraint("email", name="email"),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    email: Mapped[str] = mapped_column(String(320), nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    platform_role: Mapped[str] = mapped_column(
        String(32), nullable=False, server_default="owner"
    )
    account_state: Mapped[str] = mapped_column(
        String(32), nullable=False, server_default="active"
    )


class Owner(TimestampMixin, Base):
    __tablename__ = "owners"
    __table_args__ = (
        UniqueConstraint("user_id", name="user_id"),
        UniqueConstraint("user_id", "id", name="user_id_id"),
        CheckConstraint(
            "verification_status IN ('unverified', 'documents_submitted', "
            "'under_review', 'needs_more_information', 'verified', 'rejected', "
            "'suspended')",
            name="valid_verification_status",
        ),
        CheckConstraint(
            "phone_number IS NULL OR phone_number ~ '^\\+[1-9][0-9]{1,14}$'",
            name="valid_phone_number",
        ),
        CheckConstraint(
            "phone_public = false OR phone_number IS NOT NULL",
            name="public_phone_requires_phone_number",
        ),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(
        Uuid, ForeignKey("users.id"), nullable=False
    )
    verification_status: Mapped[str] = mapped_column(
        String(32), nullable=False, server_default="unverified"
    )
    phone_number: Mapped[str | None] = mapped_column(String(16))
    phone_public: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))


class SubscriptionPlan(TimestampMixin, Base):
    __tablename__ = "subscription_plans"
    __table_args__ = (
        CheckConstraint("code IN ('free', 'pro', 'premium')", name="valid_code"),
        CheckConstraint("btrim(name) <> ''", name="nonblank_name"),
        CheckConstraint("monthly_price >= 0", name="nonnegative_monthly_price"),
        CheckConstraint("currency = 'PHP'", name="supported_currency"),
        CheckConstraint(
            "max_properties IS NULL OR max_properties > 0",
            name="positive_property_limit",
        ),
        CheckConstraint(
            "max_rooms IS NULL OR max_rooms > 0",
            name="positive_room_limit",
        ),
        UniqueConstraint("code", name="code"),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    code: Mapped[str] = mapped_column(String(32), nullable=False)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    tagline: Mapped[str] = mapped_column(Text, nullable=False, server_default="")
    monthly_price: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    currency: Mapped[str] = mapped_column(CHAR(3), nullable=False, server_default="PHP")
    max_properties: Mapped[int | None] = mapped_column()
    max_rooms: Mapped[int | None] = mapped_column()
    fair_use_note: Mapped[str | None] = mapped_column(Text)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("true"))


class SubscriptionPlanFeature(Base):
    __tablename__ = "subscription_plan_features"
    __table_args__ = (
        ForeignKeyConstraint(
            ["plan_id"], ["subscription_plans.id"], ondelete="CASCADE"
        ),
        CheckConstraint("btrim(feature_key) <> ''", name="nonblank_feature_key"),
        CheckConstraint("btrim(feature_label) <> ''", name="nonblank_feature_label"),
        CheckConstraint("sort_order >= 0", name="nonnegative_sort_order"),
    )

    plan_id: Mapped[UUID] = mapped_column(Uuid, primary_key=True)
    feature_key: Mapped[str] = mapped_column(String(64), primary_key=True)
    feature_label: Mapped[str] = mapped_column(Text, nullable=False)
    sort_order: Mapped[int] = mapped_column(nullable=False, server_default="0")


class Subscription(TimestampMixin, Base):
    __tablename__ = "subscriptions"
    __table_args__ = (
        ForeignKeyConstraint(["owner_id"], ["owners.id"], ondelete="CASCADE"),
        ForeignKeyConstraint(["plan_id"], ["subscription_plans.id"]),
        CheckConstraint(
            "status IN ('active', 'past_due', 'cancelled', 'expired')",
            name="valid_status",
        ),
        CheckConstraint(
            "current_period_end IS NULL OR current_period_start IS NULL "
            "OR current_period_end >= current_period_start",
            name="valid_period",
        ),
        Index(
            "uq_subscriptions_current_owner",
            "owner_id",
            unique=True,
            postgresql_where=text("status IN ('active', 'past_due')"),
        ),
        UniqueConstraint("provider_subscription_id", name="provider_subscription_id"),
        Index("ix_subscriptions_owner_id", "owner_id"),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    owner_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    plan_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False, server_default="active")
    provider: Mapped[str | None] = mapped_column(String(32))
    provider_subscription_id: Mapped[str | None] = mapped_column(String(255))
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    current_period_start: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    current_period_end: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    cancel_at_period_end: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class VerificationCase(TimestampMixin, Base):
    __tablename__ = "verification_cases"
    __table_args__ = (
        UniqueConstraint("owner_id", name="uq_verification_cases_owner_id"),
        CheckConstraint(
            "status IN ('unverified', 'documents_submitted', 'under_review', "
            "'needs_more_information', 'verified', 'rejected', 'suspended')",
            name="valid_status",
        ),
        ForeignKeyConstraint(["owner_id"], ["owners.id"], ondelete="CASCADE"),
        ForeignKeyConstraint(["reviewer_user_id"], ["users.id"]),
        Index("ix_verification_cases_status", "status"),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    owner_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    status: Mapped[str] = mapped_column(
        String(32), nullable=False, server_default="unverified"
    )
    reviewer_user_id: Mapped[UUID | None] = mapped_column(Uuid)
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    finalized_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    retention_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    reviewer_note: Mapped[str | None] = mapped_column(Text)


class VerificationDocument(TimestampMixin, Base):
    __tablename__ = "verification_documents"
    __table_args__ = (
        UniqueConstraint(
            "case_id", "document_type", name="uq_verification_documents_case_type"
        ),
        CheckConstraint(
            "document_type IN ('national_id', 'business_permit')",
            name="valid_document_type",
        ),
        CheckConstraint(
            "status IN ('uploaded', 'approved', 'rejected')",
            name="valid_status",
        ),
        ForeignKeyConstraint(
            ["case_id"], ["verification_cases.id"], ondelete="CASCADE"
        ),
        Index("ix_verification_documents_retention", "created_at"),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    case_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    document_type: Mapped[str] = mapped_column(String(32), nullable=False)
    status: Mapped[str] = mapped_column(
        String(16), nullable=False, server_default="uploaded"
    )
    storage_key: Mapped[str] = mapped_column(String(128), nullable=False)
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    content_type: Mapped[str] = mapped_column(String(100), nullable=False)
    size_bytes: Mapped[int] = mapped_column(nullable=False)
    sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    reviewer_note: Mapped[str | None] = mapped_column(Text)


class VerificationReview(TimestampMixin, Base):
    __tablename__ = "verification_reviews"
    __table_args__ = (
        CheckConstraint(
            "decision IN ('approved', 'rejected', 'needs_more_information', 'suspended')",
            name="valid_decision",
        ),
        CheckConstraint("btrim(reason) <> ''", name="nonblank_reason"),
        ForeignKeyConstraint(
            ["case_id"], ["verification_cases.id"], ondelete="CASCADE"
        ),
        ForeignKeyConstraint(["reviewer_user_id"], ["users.id"]),
        Index("ix_verification_reviews_case", "case_id", "created_at"),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    case_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    reviewer_user_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    decision: Mapped[str] = mapped_column(String(32), nullable=False)
    reason: Mapped[str] = mapped_column(Text, nullable=False)


class Property(TimestampMixin, Base):
    __tablename__ = "properties"
    __table_args__ = (
        UniqueConstraint("id", "owner_id", name="uq_properties_id_owner_id"),
        CheckConstraint(
            "status IN ('draft', 'active', 'inactive', 'archived')",
            name="valid_status",
        ),
        CheckConstraint("btrim(name) <> ''", name="nonblank_name"),
        CheckConstraint("btrim(address_line1) <> ''", name="nonblank_address"),
        CheckConstraint("btrim(barangay) <> ''", name="nonblank_barangay"),
        CheckConstraint("btrim(city) <> ''", name="nonblank_city"),
        CheckConstraint("btrim(province) <> ''", name="nonblank_province"),
        CheckConstraint("btrim(postal_code) <> ''", name="nonblank_postal_code"),
        Index("ix_properties_owner_id", "owner_id"),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    owner_id: Mapped[UUID] = mapped_column(
        Uuid, ForeignKey("owners.id"), nullable=False
    )
    name: Mapped[str] = mapped_column(Text, nullable=False)
    address_line1: Mapped[str] = mapped_column(Text, nullable=False)
    barangay: Mapped[str] = mapped_column(Text, nullable=False)
    city: Mapped[str] = mapped_column(Text, nullable=False)
    province: Mapped[str] = mapped_column(Text, nullable=False)
    postal_code: Mapped[str] = mapped_column(Text, nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, server_default="")
    image_storage_key: Mapped[str | None] = mapped_column(String(36))
    status: Mapped[str] = mapped_column(
        String(16), nullable=False, server_default="draft"
    )


class PropertyPolicy(TimestampMixin, Base):
    __tablename__ = "property_policies"
    __table_args__ = (
        ForeignKeyConstraint(
            ["property_id"], ["properties.id"], ondelete="CASCADE"
        ),
        CheckConstraint(
            "curfew IN ('No curfew', '10:00 PM', '11:00 PM', '12:00 AM')",
            name="valid_curfew",
        ),
        CheckConstraint(
            "gender_policy IN ('All genders', 'Men only', 'Women only', "
            "'Separate rooms for men and women')",
            name="valid_gender_policy",
        ),
    )

    property_id: Mapped[UUID] = mapped_column(Uuid, primary_key=True)
    curfew: Mapped[str] = mapped_column(String(50), nullable=False, server_default="No curfew")
    gender_policy: Mapped[str] = mapped_column(String(50), nullable=False, server_default="All genders")


class Room(TimestampMixin, Base):
    __tablename__ = "rooms"
    __table_args__ = (
        ForeignKeyConstraint(
            ["property_id", "owner_id"],
            ["properties.id", "properties.owner_id"],
            name="fk_rooms_property_owner",
        ),
        UniqueConstraint("id", "owner_id", name="uq_rooms_id_owner_id"),
        CheckConstraint("btrim(name) <> ''", name="nonblank_name"),
        CheckConstraint(
            "room_number IS NULL OR btrim(room_number) <> ''",
            name="nonblank_room_number",
        ),
        CheckConstraint(
            "room_type IN ('single', 'shared')",
            name="valid_room_type",
        ),
        CheckConstraint("room_style IN ('standard', 'studio')", name="valid_room_style"),
        CheckConstraint("bathroom_access IN ('shared', 'private')", name="valid_bathroom_access"),
        CheckConstraint(
            "availability_status IN ('available', 'reserved', 'maintenance')",
            name="valid_availability_status",
        ),
        CheckConstraint("monthly_rent > 0", name="positive_monthly_rent"),
        CheckConstraint("bed_count IS NULL OR bed_count BETWEEN 1 AND 100", name="valid_bed_count"),
        CheckConstraint(
            "bed_count IS NULL OR (bed_count = 1 AND room_type = 'single') OR "
            "(bed_count > 1 AND room_type = 'shared')",
            name="bed_count_matches_room_type",
        ),
        Index("ix_rooms_owner_id", "owner_id"),
        Index(
            "uq_rooms_property_lower_name",
            "property_id",
            func.lower(text("name")),
            unique=True,
        ),
        Index(
            "uq_rooms_property_lower_room_number",
            "property_id",
            func.lower(text("room_number")),
            unique=True,
            postgresql_where=text("room_number IS NOT NULL"),
        ),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    property_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    owner_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    room_number: Mapped[str | None] = mapped_column(String(32))
    bed_count: Mapped[int | None] = mapped_column()
    room_type: Mapped[str] = mapped_column(String(32), nullable=False)
    room_style: Mapped[str] = mapped_column(String(16), nullable=False, server_default="standard")
    bathroom_access: Mapped[str] = mapped_column(String(16), nullable=False, server_default="shared")
    monthly_rent: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    image_storage_key: Mapped[str | None] = mapped_column(String(36))
    availability_status: Mapped[str] = mapped_column(
        String(16), nullable=False, server_default="available"
    )


class StayRequest(TimestampMixin, Base):
    __tablename__ = "stay_requests"
    __table_args__ = (
        ForeignKeyConstraint(
            ["property_id", "owner_id"],
            ["properties.id", "properties.owner_id"],
            name="fk_stay_requests_property_owner",
        ),
        ForeignKeyConstraint(
            ["room_id", "owner_id"],
            ["rooms.id", "rooms.owner_id"],
            name="fk_stay_requests_room_owner",
        ),
        ForeignKeyConstraint(["renter_user_id"], ["users.id"], ondelete="CASCADE"),
        ForeignKeyConstraint(
            ["assignment_id", "owner_id"],
            ["room_assignments.id", "room_assignments.owner_id"],
            name="fk_stay_requests_assignment_owner",
        ),
        UniqueConstraint("assignment_id", name="uq_stay_requests_assignment"),
        CheckConstraint(
            "status IN ('pending', 'accepted', 'declined', 'cancelled')",
            name="valid_stay_request_status",
        ),
        CheckConstraint(
            "length(btrim(renter_name)) BETWEEN 1 AND 200",
            name="valid_stay_request_name",
        ),
        CheckConstraint(
            "renter_name !~ '[[:cntrl:]]'",
            name="stay_request_name_without_control_characters",
        ),
        CheckConstraint(
            "renter_phone ~ '^\\+[1-9][0-9]{1,14}$'",
            name="valid_stay_request_phone",
        ),
        CheckConstraint(
            "message IS NULL OR length(message) <= 2000",
            name="valid_stay_request_message_length",
        ),
        Index("ix_stay_requests_owner_status", "owner_id", "status", "created_at"),
        Index("ix_stay_requests_renter_created", "renter_user_id", "created_at"),
        Index(
            "uq_stay_requests_active_renter_room",
            "renter_user_id",
            "room_id",
            unique=True,
            postgresql_where=text("status = 'pending' OR (status = 'accepted' AND moved_in_at IS NULL)"),
        ),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    renter_user_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    owner_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    property_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    room_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    renter_name: Mapped[str] = mapped_column(Text, nullable=False)
    renter_phone: Mapped[str] = mapped_column(String(16), nullable=False)
    message: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(16), nullable=False, server_default="pending")
    owner_response: Mapped[str | None] = mapped_column(Text)
    assignment_id: Mapped[UUID | None] = mapped_column(Uuid)
    moved_in_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class PropertyAmenity(Base):
    __tablename__ = "property_amenities"
    __table_args__ = (
        ForeignKeyConstraint(
            ["property_id", "owner_id"],
            ["properties.id", "properties.owner_id"],
            name="fk_property_amenities_property_owner",
            ondelete="CASCADE",
        ),
        CheckConstraint(
            "amenity_key IN ('cctv', 'wifi', 'laundry_area', 'kitchen_access', "
            "'parking', 'study_area', 'water_24_7', 'generator')",
            name="valid_amenity_key",
        ),
    )

    property_id: Mapped[UUID] = mapped_column(Uuid, primary_key=True)
    amenity_key: Mapped[str] = mapped_column(String(64), primary_key=True)
    owner_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)


class RoomAmenity(Base):
    __tablename__ = "room_amenities"
    __table_args__ = (
        ForeignKeyConstraint(
            ["room_id", "owner_id"],
            ["rooms.id", "rooms.owner_id"],
            name="fk_room_amenities_room_owner",
            ondelete="CASCADE",
        ),
        CheckConstraint(
            "amenity_key IN ('wifi', 'air_conditioning', 'private_bathroom', "
            "'study_desk', 'wardrobe', 'window')",
            name="valid_amenity_key",
        ),
    )

    room_id: Mapped[UUID] = mapped_column(Uuid, primary_key=True)
    amenity_key: Mapped[str] = mapped_column(String(64), primary_key=True)
    owner_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)


class BoardlySession(TimestampMixin, Base):
    __tablename__ = "sessions"
    __table_args__ = (
        UniqueConstraint("token_hash", name="token_hash"),
        CheckConstraint(
            "idle_expires_at > last_activity_at AND "
            "idle_expires_at <= last_activity_at + INTERVAL '7 days'",
            name="idle_lifetime",
        ),
        CheckConstraint(
            "absolute_expires_at > created_at AND "
            "absolute_expires_at <= created_at + INTERVAL '30 days'",
            name="absolute_lifetime",
        ),
        CheckConstraint(
            "idle_expires_at <= absolute_expires_at",
            name="idle_before_absolute_expiry",
        ),
        CheckConstraint(
            "last_activity_at >= created_at AND "
            "last_activity_at <= absolute_expires_at",
            name="activity_within_session_lifetime",
        ),
        Index("ix_sessions_user_id", "user_id"),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(
        Uuid, ForeignKey("users.id"), nullable=False
    )
    token_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    csrf_token_hash: Mapped[str | None] = mapped_column(String(64))
    last_activity_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
    idle_expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
    absolute_expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class AccountClosureRequest(Base):
    __tablename__ = "account_closure_requests"
    __table_args__ = (
        CheckConstraint(
            "status IN ('pending', 'withdrawn', 'confirmed', 'under_review', 'completed')",
            name="valid_status",
        ),
        ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        Index(
            "uq_account_closure_requests_pending_user",
            "user_id",
            unique=True,
            postgresql_where=text("status = 'pending'"),
        ),
        Index("ix_account_closure_requests_status_created", "status", "created_at"),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False, server_default="pending")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now())
    confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    reviewer_user_id: Mapped[UUID | None] = mapped_column(Uuid, ForeignKey("users.id"))


class PasswordResetToken(Base):
    __tablename__ = "password_reset_tokens"
    __table_args__ = (
        UniqueConstraint("token_hash", name="uq_password_reset_tokens_token_hash"),
        CheckConstraint("expires_at > created_at", name="valid_expiry"),
        ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        Index("ix_password_reset_tokens_user_id", "user_id"),
        Index("ix_password_reset_tokens_expires_at", "expires_at"),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    token_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    consumed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class LoginAttempt(Base):
    __tablename__ = "login_attempts"
    __table_args__ = (
        UniqueConstraint("key_type", "key_digest", name="uq_login_attempts_key"),
        CheckConstraint(
            "key_type IN ('account', 'source', 'registration_account', 'registration_source', "
            "'password_reset_account', 'password_reset_source')",
            name="valid_key_type",
        ),
        CheckConstraint("failure_count > 0", name="positive_failure_count"),
        Index("ix_login_attempts_expires_at", "expires_at"),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    key_type: Mapped[str] = mapped_column(String(32), nullable=False)
    key_digest: Mapped[str] = mapped_column(String(64), nullable=False)
    window_started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    failure_count: Mapped[int] = mapped_column(nullable=False)
    next_allowed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class OwnerInvitation(Base):
    __tablename__ = "owner_invitations"
    __table_args__ = (
        UniqueConstraint("token_hash", name="uq_owner_invitations_token_hash"),
        CheckConstraint("email = lower(btrim(email))", name="normalized_email"),
        CheckConstraint("expires_at > created_at", name="valid_expiry"),
        CheckConstraint(
            "(consumed_at IS NULL AND consumed_by_user_id IS NULL) OR "
            "(consumed_at IS NOT NULL AND consumed_by_user_id IS NOT NULL)",
            name="consumption_has_user",
        ),
        CheckConstraint(
            "revoked_at IS NULL OR consumed_at IS NULL", name="not_revoked_and_consumed"
        ),
        Index("ix_owner_invitations_retention", "expires_at", "consumed_at", "revoked_at"),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    email: Mapped[str] = mapped_column(String(320), nullable=False)
    token_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    consumed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    consumed_by_user_id: Mapped[UUID | None] = mapped_column(Uuid, ForeignKey("users.id"))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Tenant(TimestampMixin, Base):
    __tablename__ = "tenants"
    __table_args__ = (
        UniqueConstraint("id", "owner_id", name="uq_tenants_id_owner_id"),
        CheckConstraint(
            "length(btrim(full_name)) BETWEEN 1 AND 200",
            name="valid_full_name_length",
        ),
        CheckConstraint(
            "full_name !~ '[[:cntrl:]]'",
            name="full_name_without_control_characters",
        ),
        CheckConstraint(
            "phone_number IS NULL OR phone_number ~ '^\\+[1-9][0-9]{1,14}$'",
            name="valid_e164_phone",
        ),
        CheckConstraint(
            "anonymized_at IS NULL OR "
            "(archived_at IS NOT NULL AND phone_number IS NULL "
            "AND full_name = 'Former tenant')",
            name="anonymized_profile",
        ),
        Index("ix_tenants_owner_name", "owner_id", "full_name"),
        Index("ix_tenants_owner_id", "owner_id"),
        UniqueConstraint("owner_id", "renter_user_id", name="uq_tenants_owner_renter_user"),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    owner_id: Mapped[UUID] = mapped_column(
        Uuid, ForeignKey("owners.id"), nullable=False
    )
    renter_user_id: Mapped[UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL")
    )
    full_name: Mapped[str] = mapped_column(Text, nullable=False)
    phone_number: Mapped[str | None] = mapped_column(String(16))
    privacy_notice_acknowledged_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True)
    )
    renter_presence_notice_acknowledged_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True)
    )
    archived_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    anonymized_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class RoomAssignment(TimestampMixin, Base):
    __tablename__ = "room_assignments"
    __table_args__ = (
        ForeignKeyConstraint(
            ["room_id", "owner_id"],
            ["rooms.id", "rooms.owner_id"],
            name="fk_room_assignments_room_owner",
        ),
        ForeignKeyConstraint(
            ["tenant_id", "owner_id"],
            ["tenants.id", "tenants.owner_id"],
            name="fk_room_assignments_tenant_owner",
        ),
        UniqueConstraint(
            "id", "owner_id", name="uq_room_assignments_id_owner_id"
        ),
        CheckConstraint(
            "state IN ('active', 'ended')", name="valid_assignment_state"
        ),
        CheckConstraint("agreed_rent > 0", name="positive_agreed_rent"),
        CheckConstraint(
            "end_date IS NULL OR end_date >= start_date", name="valid_assignment_dates"
        ),
        CheckConstraint(
            "(state = 'active' AND end_date IS NULL) OR "
            "(state = 'ended' AND end_date IS NOT NULL)",
            name="state_matches_end_date",
        ),
        CheckConstraint(
            "presence_status IN ('unknown', 'at_property', 'away', 'at_home')",
            name="valid_presence_status",
        ),
        Index("ix_room_assignments_owner_id", "owner_id"),
        Index(
            "uq_room_assignments_active_room",
            "room_id",
            unique=True,
            postgresql_where=text("state = 'active'"),
        ),
        Index("ix_room_assignments_tenant_start", "tenant_id", "start_date"),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    owner_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    room_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    tenant_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    start_date: Mapped[date] = mapped_column(Date, nullable=False)
    end_date: Mapped[date | None] = mapped_column(Date)
    agreed_rent: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    presence_status: Mapped[str] = mapped_column(
        String(24), nullable=False, server_default="unknown"
    )
    state: Mapped[str] = mapped_column(
        String(16), nullable=False, server_default="active"
    )


class RentCharge(TimestampMixin, Base):
    __tablename__ = "rent_charges"
    __table_args__ = (
        ForeignKeyConstraint(
            ["assignment_id", "owner_id"],
            ["room_assignments.id", "room_assignments.owner_id"],
            name="fk_rent_charges_assignment_owner",
        ),
        ForeignKeyConstraint(
            ["created_by_user_id", "owner_id"],
            ["owners.user_id", "owners.id"],
            name="fk_rent_charges_creator_owner",
        ),
        ForeignKeyConstraint(
            ["predecessor_charge_id", "owner_id"],
            ["rent_charges.id", "rent_charges.owner_id"],
            name="fk_rent_charges_predecessor_owner",
        ),
        ForeignKeyConstraint(
            ["replacement_charge_id", "owner_id"],
            ["rent_charges.id", "rent_charges.owner_id"],
            name="fk_rent_charges_replacement_owner",
        ),
        UniqueConstraint("id", "owner_id", name="uq_rent_charges_id_owner_id"),
        CheckConstraint(
            "period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'",
            name="valid_period",
        ),
        CheckConstraint("amount > 0", name="positive_amount"),
        CheckConstraint("state IN ('open', 'void')", name="valid_state"),
        CheckConstraint(
            "(state = 'open' AND void_reason IS NULL AND voided_at IS NULL) OR "
            "(state = 'void' AND btrim(void_reason) <> '' AND voided_at IS NOT NULL)",
            name="valid_void_metadata",
        ),
        CheckConstraint(
            "predecessor_charge_id IS NULL OR predecessor_charge_id <> id",
            name="not_own_predecessor",
        ),
        CheckConstraint(
            "replacement_charge_id IS NULL OR replacement_charge_id <> id",
            name="not_own_replacement",
        ),
        UniqueConstraint("predecessor_charge_id", name="predecessor_charge_id"),
        Index("ix_rent_charges_owner_id", "owner_id"),
        Index(
            "uq_rent_charges_nonvoid_period",
            "assignment_id",
            "period",
            unique=True,
            postgresql_where=text("state <> 'void'"),
        ),
        Index("ix_rent_charges_due_state", "owner_id", "due_date", "state"),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    assignment_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    owner_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    period: Mapped[str] = mapped_column(CHAR(7), nullable=False)
    due_date: Mapped[date] = mapped_column(Date, nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    state: Mapped[str] = mapped_column(String(8), nullable=False, server_default="open")
    void_reason: Mapped[str | None] = mapped_column(Text)
    voided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    predecessor_charge_id: Mapped[UUID | None] = mapped_column(Uuid)
    replacement_charge_id: Mapped[UUID | None] = mapped_column(Uuid)
    created_by_user_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)


class RentReceipt(TimestampMixin, Base):
    __tablename__ = "rent_receipts"
    __table_args__ = (
        ForeignKeyConstraint(
            ["charge_id", "owner_id"],
            ["rent_charges.id", "rent_charges.owner_id"],
            name="fk_rent_receipts_charge_owner",
        ),
        ForeignKeyConstraint(
            ["recorded_by_user_id", "owner_id"],
            ["owners.user_id", "owners.id"],
            name="fk_rent_receipts_recorder_owner",
        ),
        UniqueConstraint("id", "owner_id", name="uq_rent_receipts_id_owner_id"),
        CheckConstraint("amount > 0", name="positive_amount"),
        CheckConstraint("source = 'manual'", name="manual_source_only"),
        Index("ix_rent_receipts_owner_date", "owner_id", "received_at"),
        Index("ix_rent_receipts_charge_id", "charge_id"),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    charge_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    owner_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    received_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    recorded_by_user_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    source: Mapped[str] = mapped_column(
        String(16), nullable=False, server_default="manual"
    )


class RentReceiptReversal(TimestampMixin, Base):
    __tablename__ = "rent_receipt_reversals"
    __table_args__ = (
        ForeignKeyConstraint(
            ["receipt_id", "owner_id"],
            ["rent_receipts.id", "rent_receipts.owner_id"],
            name="fk_rent_receipt_reversals_receipt_owner",
        ),
        ForeignKeyConstraint(
            ["recorded_by_user_id", "owner_id"],
            ["owners.user_id", "owners.id"],
            name="fk_rent_receipt_reversals_recorder_owner",
        ),
        CheckConstraint("amount > 0", name="positive_amount"),
        CheckConstraint("btrim(reason) <> ''", name="nonblank_reason"),
        Index(
            "ix_rent_receipt_reversals_owner_date", "owner_id", "reversed_at"
        ),
        Index("ix_rent_receipt_reversals_receipt_id", "receipt_id"),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    receipt_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    owner_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    reversed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
    recorded_by_user_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)


class IncomeEntry(TimestampMixin, Base):
    __tablename__ = "income_entries"
    __table_args__ = (
        ForeignKeyConstraint(
            ["property_id", "owner_id"],
            ["properties.id", "properties.owner_id"],
            name="fk_income_entries_property_owner",
        ),
        ForeignKeyConstraint(
            ["recorded_by_user_id", "owner_id"],
            ["owners.user_id", "owners.id"],
            name="fk_income_entries_recorder_owner",
        ),
        ForeignKeyConstraint(
            ["predecessor_entry_id", "owner_id"],
            ["income_entries.id", "income_entries.owner_id"],
            name="fk_income_entries_predecessor_owner",
        ),
        ForeignKeyConstraint(
            ["replacement_entry_id", "owner_id"],
            ["income_entries.id", "income_entries.owner_id"],
            name="fk_income_entries_replacement_owner",
        ),
        UniqueConstraint("id", "owner_id", name="uq_income_entries_id_owner_id"),
        CheckConstraint("amount > 0", name="positive_amount"),
        CheckConstraint(
            "(voided_at IS NULL AND void_reason IS NULL) OR "
            "(voided_at IS NOT NULL AND btrim(void_reason) <> '')",
            name="valid_void_metadata",
        ),
        CheckConstraint(
            "predecessor_entry_id IS NULL OR predecessor_entry_id <> id",
            name="not_own_predecessor",
        ),
        CheckConstraint(
            "replacement_entry_id IS NULL OR replacement_entry_id <> id",
            name="not_own_replacement",
        ),
        UniqueConstraint("predecessor_entry_id", name="predecessor_entry_id"),
        Index("ix_income_entries_owner_date", "owner_id", "received_date"),
        Index("ix_income_entries_property_id", "property_id"),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    property_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    owner_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    received_date: Mapped[date] = mapped_column(Date, nullable=False)
    category: Mapped[str] = mapped_column(Text, nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, server_default="")
    recorded_by_user_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    voided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    void_reason: Mapped[str | None] = mapped_column(Text)
    predecessor_entry_id: Mapped[UUID | None] = mapped_column(Uuid)
    replacement_entry_id: Mapped[UUID | None] = mapped_column(Uuid)


class Expense(TimestampMixin, Base):
    __tablename__ = "expenses"
    __table_args__ = (
        ForeignKeyConstraint(
            ["property_id", "owner_id"],
            ["properties.id", "properties.owner_id"],
            name="fk_expenses_property_owner",
        ),
        ForeignKeyConstraint(
            ["recorded_by_user_id", "owner_id"],
            ["owners.user_id", "owners.id"],
            name="fk_expenses_recorder_owner",
        ),
        ForeignKeyConstraint(
            ["predecessor_expense_id", "owner_id"],
            ["expenses.id", "expenses.owner_id"],
            name="fk_expenses_predecessor_owner",
        ),
        ForeignKeyConstraint(
            ["replacement_expense_id", "owner_id"],
            ["expenses.id", "expenses.owner_id"],
            name="fk_expenses_replacement_owner",
        ),
        UniqueConstraint("id", "owner_id", name="uq_expenses_id_owner_id"),
        CheckConstraint("amount > 0", name="positive_amount"),
        CheckConstraint(
            "(voided_at IS NULL AND void_reason IS NULL) OR "
            "(voided_at IS NOT NULL AND btrim(void_reason) <> '')",
            name="valid_void_metadata",
        ),
        CheckConstraint(
            "predecessor_expense_id IS NULL OR predecessor_expense_id <> id",
            name="not_own_predecessor",
        ),
        CheckConstraint(
            "replacement_expense_id IS NULL OR replacement_expense_id <> id",
            name="not_own_replacement",
        ),
        UniqueConstraint("predecessor_expense_id", name="predecessor_expense_id"),
        Index("ix_expenses_owner_date", "owner_id", "paid_date"),
        Index("ix_expenses_property_id", "property_id"),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    property_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    owner_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    paid_date: Mapped[date] = mapped_column(Date, nullable=False)
    category: Mapped[str] = mapped_column(Text, nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, server_default="")
    recorded_by_user_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    voided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    void_reason: Mapped[str | None] = mapped_column(Text)
    predecessor_expense_id: Mapped[UUID | None] = mapped_column(Uuid)
    replacement_expense_id: Mapped[UUID | None] = mapped_column(Uuid)


class AuditEvent(Base):
    __tablename__ = "audit_events"
    __table_args__ = (
        ForeignKeyConstraint(
            ["actor_user_id", "owner_id"],
            ["owners.user_id", "owners.id"],
            name="fk_audit_events_actor_owner",
        ),
        CheckConstraint(
            "entity_type IN ("
            "'property', 'room', 'tenant', 'room_assignment', 'rent_charge', "
            "'rent_receipt', 'rent_receipt_reversal', 'income_entry', 'expense', "
            "'property_policy', 'subscription', 'owner')",
            name="valid_entity_type",
        ),
        CheckConstraint("btrim(action) <> ''", name="nonblank_action"),
        CheckConstraint(
            "reason IS NULL OR btrim(reason) <> ''", name="nonblank_optional_reason"
        ),
        Index("ix_audit_events_owner_entity_time", "owner_id", "entity_type", "entity_id", "occurred_at"),
        Index("ix_audit_events_owner_id", "owner_id"),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    owner_id: Mapped[UUID] = mapped_column(
        Uuid, ForeignKey("owners.id"), nullable=False
    )
    actor_user_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    action: Mapped[str] = mapped_column(String(64), nullable=False)
    entity_type: Mapped[str] = mapped_column(String(32), nullable=False)
    entity_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    occurred_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    reason: Mapped[str | None] = mapped_column(Text)
