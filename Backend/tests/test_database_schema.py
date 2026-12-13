from __future__ import annotations

import os
from datetime import date
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path
from uuid import uuid4

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from sqlalchemy.engine import make_url

from app.db.models import (
    BoardlySession,
    Owner,
    OwnerInvitation,
    Property,
    RentCharge,
    Room,
    RoomAssignment,
    Tenant,
    User,
)
from app.db.session import get_engine


TEST_DATABASE_URL = os.environ.get("BOARDLY_TEST_DATABASE_URL")
if not TEST_DATABASE_URL:
    pytest.skip(
        "Set BOARDLY_TEST_DATABASE_URL to a dedicated local PostgreSQL test database.",
        allow_module_level=True,
    )

test_url = make_url(TEST_DATABASE_URL)
if not test_url.drivername.startswith("postgresql"):
    raise RuntimeError("Database schema tests require PostgreSQL.")
if test_url.host not in {"localhost", "127.0.0.1", "::1"}:
    raise RuntimeError("Database schema tests only run against localhost.")
if not test_url.database or "test" not in test_url.database.lower():
    raise RuntimeError("The test database name must contain 'test'.")


@pytest.fixture(scope="session")
def database_engine():
    backend_root = Path(__file__).resolve().parents[1]
    config = Config(str(backend_root / "alembic.ini"))
    previous_url = os.environ.get("DATABASE_URL")
    os.environ["DATABASE_URL"] = TEST_DATABASE_URL
    engine = create_engine(TEST_DATABASE_URL, pool_pre_ping=True)
    try:
        command.upgrade(config, "head")
        yield engine
    finally:
        engine.dispose()
        if previous_url is None:
            os.environ.pop("DATABASE_URL", None)
        else:
            os.environ["DATABASE_URL"] = previous_url


def _add_owner(session: Session, email: str) -> Owner:
    user = User(email=email, password_hash="test-only-hash")
    session.add(user)
    session.flush()
    owner = Owner(user_id=user.id)
    session.add(owner)
    session.flush()
    return owner


def _add_property_and_room(session: Session, owner: Owner) -> tuple[Property, Room]:
    property_record = Property(
        owner_id=owner.id,
        name="Test boarding house",
        address_line1="1 Test Street",
        barangay="Test",
        city="Test City",
        province="Test Province",
        postal_code="8000",
    )
    session.add(property_record)
    session.flush()
    room = Room(
        owner_id=owner.id,
        property_id=property_record.id,
        name="Room 1",
        room_type="single",
        monthly_rent=Decimal("2500.00"),
    )
    session.add(room)
    session.flush()
    return property_record, room


def test_migration_creates_approved_tables_and_postgres_constraints(database_engine):
    inspector = inspect(database_engine)
    assert set(inspector.get_table_names()) >= {
        "users",
        "owners",
        "properties",
        "rooms",
        "sessions",
        "owner_invitations",
        "verification_cases",
        "verification_documents",
        "verification_reviews",
        "tenants",
        "room_assignments",
        "rent_charges",
        "rent_receipts",
        "rent_receipt_reversals",
        "income_entries",
        "expenses",
        "audit_events",
        "alembic_version",
    }
    assert "uq_room_assignments_active_room" in {
        item["name"] for item in inspector.get_indexes("room_assignments")
    }
    assert "uq_rent_charges_nonvoid_period" in {
        item["name"] for item in inspector.get_indexes("rent_charges")
    }
    assert any(
        column["name"] == "monthly_rent"
        and str(column["type"]).upper() == "NUMERIC(12, 2)"
        for column in inspector.get_columns("rooms")
    )
    invitation_columns = {column["name"] for column in inspector.get_columns("owner_invitations")}
    assert "token_hash" in invitation_columns
    assert "token" not in invitation_columns
    assert "consumed_by_user_id" in invitation_columns
    owner_columns = {column["name"] for column in inspector.get_columns("owners")}
    assert "verification_status" in owner_columns
    user_columns = {column["name"] for column in inspector.get_columns("users")}
    assert "platform_role" in user_columns


def test_application_engine_connects_to_the_dedicated_test_database(database_engine):
    get_engine.cache_clear()
    try:
        with get_engine().connect() as connection:
            assert connection.execute(text("SELECT 1")).scalar_one() == 1
    finally:
        get_engine().dispose()
        get_engine.cache_clear()


def test_assignment_cannot_cross_owner_boundary(database_engine):
    with Session(database_engine) as session:
        first_owner = _add_owner(session, f"{uuid4()}@example.test")
        second_owner = _add_owner(session, f"{uuid4()}@example.test")
        _, room = _add_property_and_room(session, first_owner)
        tenant = Tenant(owner_id=second_owner.id, full_name="Test Tenant")
        session.add(tenant)
        session.commit()
        session.add(
            RoomAssignment(
                owner_id=first_owner.id,
                room_id=room.id,
                tenant_id=tenant.id,
                start_date=date(2026, 1, 1),
                agreed_rent=Decimal("2500.00"),
            )
        )
        with pytest.raises(IntegrityError):
            session.commit()
        session.rollback()


def test_room_names_are_unique_case_insensitively_per_property(database_engine):
    with Session(database_engine) as session:
        owner = _add_owner(session, f"{uuid4()}@example.test")
        _, room = _add_property_and_room(session, owner)
        session.add(
            Room(
                owner_id=owner.id,
                property_id=room.property_id,
                name="rOoM 1",
                room_type="single",
                monthly_rent=Decimal("2500.00"),
            )
        )
        with pytest.raises(IntegrityError):
            session.commit()


def test_occupied_is_not_a_stored_room_availability(database_engine):
    with Session(database_engine) as session:
        owner = _add_owner(session, f"{uuid4()}@example.test")
        property_record = Property(
            owner_id=owner.id,
            name="Test boarding house",
            address_line1="1 Test Street",
            barangay="Test",
            city="Test City",
            province="Test Province",
            postal_code="8000",
        )
        session.add(property_record)
        session.flush()
        session.add(
            Room(
                owner_id=owner.id,
                property_id=property_record.id,
                name="Room 2",
                room_type="single",
                monthly_rent=Decimal("2500.00"),
                availability_status="occupied",
            )
        )
        with pytest.raises(IntegrityError):
            session.commit()


def test_nonvoid_charge_period_is_unique_and_amount_is_exact(database_engine):
    with Session(database_engine) as session:
        owner = _add_owner(session, f"{uuid4()}@example.test")
        _, room = _add_property_and_room(session, owner)
        tenant = Tenant(owner_id=owner.id, full_name="Test Tenant")
        session.add(tenant)
        session.flush()
        assignment = RoomAssignment(
            owner_id=owner.id,
            room_id=room.id,
            tenant_id=tenant.id,
            start_date=date(2026, 1, 1),
            agreed_rent=Decimal("2500.00"),
        )
        session.add(assignment)
        session.flush()
        charge = RentCharge(
            owner_id=owner.id,
            assignment_id=assignment.id,
            period="2026-01",
            due_date=date(2026, 1, 5),
            amount=Decimal("2500.00"),
            created_by_user_id=owner.user_id,
        )
        session.add(charge)
        session.commit()
        assert charge.amount == Decimal("2500.00")

        session.add(
            RentCharge(
                owner_id=owner.id,
                assignment_id=assignment.id,
                period="2026-01",
                due_date=date(2026, 1, 5),
                amount=Decimal("100.00"),
                created_by_user_id=owner.user_id,
            )
        )
        with pytest.raises(IntegrityError):
            session.commit()


def test_session_lifetime_columns_use_timezone_aware_timestamps(database_engine):
    inspector = inspect(database_engine)
    columns = {
        column["name"]: column
        for column in inspector.get_columns("sessions")
    }
    for name in (
        "created_at",
        "last_activity_at",
        "idle_expires_at",
        "absolute_expires_at",
        "revoked_at",
    ):
        assert columns[name]["type"].timezone is True


def test_invitation_constraints_reject_raw_shape_and_invalid_states(database_engine):
    from sqlalchemy.exc import IntegrityError

    now = datetime.now(timezone.utc)
    with Session(database_engine) as session:
        session.add(
            OwnerInvitation(
                email="NOT-NORMALIZED@example.test",
                token_hash="a" * 64,
                created_at=now,
                expires_at=now + timedelta(hours=24),
            )
        )
        with pytest.raises(IntegrityError):
            session.commit()
        session.rollback()
        invitation = OwnerInvitation(
            email=f"{uuid4()}@example.test",
            token_hash="c" * 64,
            created_at=now,
            expires_at=now + timedelta(hours=24),
        )
        session.add(invitation)
        session.commit()
        session.add(
            OwnerInvitation(
                email=f"{uuid4()}@example.test",
                token_hash="c" * 64,
                created_at=now,
                expires_at=now + timedelta(hours=24),
            )
        )
        with pytest.raises(IntegrityError):
            session.commit()
        session.rollback()
        session.add(
            OwnerInvitation(
                email=f"{uuid4()}@example.test",
                token_hash="b" * 64,
                created_at=now,
                expires_at=now,
                consumed_at=now,
            )
        )
        with pytest.raises(IntegrityError):
            session.commit()
        session.rollback()


def test_idle_session_lifetime_slides_with_last_activity(database_engine):
    created_at = datetime(2026, 1, 1, tzinfo=timezone.utc)
    last_activity_at = created_at + timedelta(days=10)
    with Session(database_engine) as session:
        user = User(
            email=f"{uuid4()}@example.test",
            password_hash="test-only-hash",
        )
        session.add(user)
        session.flush()
        session.add(
            BoardlySession(
                user_id=user.id,
                token_hash=str(uuid4()),
                created_at=created_at,
                last_activity_at=last_activity_at,
                idle_expires_at=last_activity_at + timedelta(days=7),
                absolute_expires_at=created_at + timedelta(days=30),
            )
        )
        session.commit()


def test_only_one_active_assignment_is_allowed_per_room(database_engine):
    with Session(database_engine) as session:
        owner = _add_owner(session, f"{uuid4()}@example.test")
        _, room = _add_property_and_room(session, owner)
        tenant = Tenant(owner_id=owner.id, full_name="Test Tenant")
        session.add(tenant)
        session.flush()
        session.add(
            RoomAssignment(
                owner_id=owner.id,
                room_id=room.id,
                tenant_id=tenant.id,
                start_date=date(2026, 1, 1),
                agreed_rent=Decimal("2500.00"),
            )
        )
        session.commit()
        session.add(
            RoomAssignment(
                owner_id=owner.id,
                room_id=room.id,
                tenant_id=tenant.id,
                start_date=date(2026, 2, 1),
                agreed_rent=Decimal("2500.00"),
            )
        )
        with pytest.raises(IntegrityError):
            session.commit()
