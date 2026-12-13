from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from uuid import UUID, uuid4

from fastapi.testclient import TestClient
from sqlalchemy import select

from test_auth_api import ORIGIN, register
from test_tenants_assignments_api import create_property_with_rooms, create_tenant, start_assignment


def setup_assignment(client, suffix: str = "A") -> tuple[str, str, str]:
    csrf, _ = register(client, f"{uuid4()}@example.test")
    _, rooms = create_property_with_rooms(client, csrf, f"Rent house {suffix}", (f"Room {suffix}",))
    tenant = create_tenant(client, csrf, f"Synthetic rent tenant {suffix}").json()
    assignment = start_assignment(client, csrf, rooms[0]["id"], tenant["id"])
    assert assignment.status_code == 201, assignment.text
    return csrf, assignment.json()["id"], rooms[0]["id"]


def create_charge(client, csrf: str, assignment_id: str, **payload):
    return client.post(
        f"/api/v1/assignments/{assignment_id}/rent-charges",
        headers={**ORIGIN, "X-CSRF-Token": csrf},
        json={"period": "2026-10", "due_date": "2026-10-30", "amount": "1000.00", **payload},
    )


def test_charge_validation_duplicate_balances_and_overdue_boundary(client):
    csrf, assignment_id, _ = setup_assignment(client)
    missing_due = client.post(
        f"/api/v1/assignments/{assignment_id}/rent-charges",
        headers={**ORIGIN, "X-CSRF-Token": csrf},
        json={"period": "2026-10", "amount": "1000.00"},
    )
    assert missing_due.status_code == 422
    assert create_charge(client, csrf, assignment_id, period="2026-13").status_code == 422
    assert create_charge(client, csrf, assignment_id, period="0000-01").status_code == 422
    assert create_charge(client, csrf, assignment_id, due_date="2026-02-30").status_code == 422

    created = create_charge(client, csrf, assignment_id, due_date="2026-10-20")
    assert created.status_code == 201, created.text
    charge = created.json()
    assert charge["amount"] == "1000.00"
    assert charge["outstanding_balance"] == "1000.00"
    assert charge["is_overdue"] is True  # Current local test date is after the due date.
    assert create_charge(client, csrf, assignment_id).status_code == 409

    before_due = client.get(f"/api/v1/rent-charges/{charge['id']}?as_of=2026-10-19").json()
    on_due = client.get(f"/api/v1/rent-charges/{charge['id']}?as_of=2026-10-20").json()
    after_due = client.get(f"/api/v1/rent-charges/{charge['id']}?as_of=2026-10-21").json()
    assert before_due["is_overdue"] is False
    assert on_due["is_overdue"] is False
    assert after_due["is_overdue"] is True
    assert client.get("/api/v1/rent-charges?period=2026-10").json()["items"][0]["id"] == charge["id"]


def test_partial_full_receipts_reversal_void_and_linked_replacement(client):
    csrf, assignment_id, _ = setup_assignment(client)
    charge = create_charge(client, csrf, assignment_id).json()
    receipt_url = f"/api/v1/rent-charges/{charge['id']}/receipts"
    first = client.post(
        receipt_url,
        headers={**ORIGIN, "X-CSRF-Token": csrf},
        json={"amount": "400.00", "received_date": "2026-10-18"},
    )
    second = client.post(
        receipt_url,
        headers={**ORIGIN, "X-CSRF-Token": csrf},
        json={"amount": "600.00", "received_date": "2026-10-20"},
    )
    assert first.status_code == second.status_code == 201
    assert first.json()["source"] == "manual"
    assert "not electronically verified" in first.json()["payment_status"]
    paid = client.get(f"/api/v1/rent-charges/{charge['id']}").json()
    assert paid["paid_amount"] == "1000.00"
    assert paid["outstanding_balance"] == "0.00"
    assert paid["is_overdue"] is False
    assert client.post(
        receipt_url,
        headers={**ORIGIN, "X-CSRF-Token": csrf},
        json={"amount": "0.00", "received_date": "2026-10-20"},
    ).status_code == 422
    assert client.post(
        receipt_url,
        headers={**ORIGIN, "X-CSRF-Token": csrf},
        json={"amount": "-1.00", "received_date": "2026-10-20"},
    ).status_code == 422
    assert client.post(
        receipt_url,
        headers={**ORIGIN, "X-CSRF-Token": csrf},
        json={"amount": 0.01, "received_date": "2026-10-20"},
    ).status_code == 422
    assert client.post(
        receipt_url,
        headers={**ORIGIN, "X-CSRF-Token": csrf},
        json={"amount": "0.01", "received_date": "2026-10-20"},
    ).status_code == 409

    block_void = client.post(
        f"/api/v1/rent-charges/{charge['id']}/void",
        headers={**ORIGIN, "X-CSRF-Token": csrf},
        json={"reason": "Incorrect rent amount"},
    )
    assert block_void.status_code == 409

    reversal = client.post(
        f"/api/v1/rent-receipts/{second.json()['id']}/reversals",
        headers={**ORIGIN, "X-CSRF-Token": csrf},
        json={"amount": "200.00", "reason": "Synthetic partial correction"},
    )
    assert reversal.status_code == 201, reversal.text
    assert client.get(f"/api/v1/rent-charges/{charge['id']}").json()["outstanding_balance"] == "200.00"
    invalid_reversal = client.post(
        f"/api/v1/rent-receipts/{second.json()['id']}/reversals",
        headers={**ORIGIN, "X-CSRF-Token": csrf},
        json={"amount": "401.00", "reason": "Too much"},
    )
    assert invalid_reversal.status_code == 409
    assert client.post(
        f"/api/v1/rent-receipts/{second.json()['id']}/reversals",
        headers={**ORIGIN, "X-CSRF-Token": csrf},
        json={"amount": "0.00", "reason": "Zero reversal"},
    ).status_code == 422
    assert client.post(
        f"/api/v1/rent-receipts/{second.json()['id']}/reversals",
        headers={**ORIGIN, "X-CSRF-Token": csrf},
        json={"amount": "-0.01", "reason": "Invalid amount"},
    ).status_code == 422
    final_reversal = client.post(
        f"/api/v1/rent-receipts/{second.json()['id']}/reversals",
        headers={**ORIGIN, "X-CSRF-Token": csrf},
        json={"amount": "400.00", "reason": "Synthetic full correction"},
    )
    assert final_reversal.status_code == 201
    first_full_reversal = client.post(
        f"/api/v1/rent-receipts/{first.json()['id']}/reversals",
        headers={**ORIGIN, "X-CSRF-Token": csrf},
        json={"amount": "400.00", "reason": "Synthetic full reversal"},
    )
    assert first_full_reversal.status_code == 201
    first_history = client.get(receipt_url).json()["items"]
    assert first_history[0]["reversals"]
    assert client.get(f"/api/v1/rent-charges/{charge['id']}").json()["outstanding_balance"] == "1000.00"

    voided = client.post(
        f"/api/v1/rent-charges/{charge['id']}/void",
        headers={**ORIGIN, "X-CSRF-Token": csrf},
        json={"reason": "Synthetic correction after reversing receipts"},
    )
    assert voided.status_code == 200, voided.text
    assert voided.json()["status"] == "void"
    replacement = create_charge(client, csrf, assignment_id).json()
    assert replacement["predecessor_charge_id"] == charge["id"]
    old = client.get(f"/api/v1/rent-charges/{charge['id']}").json()
    assert old["replacement_charge_id"] == replacement["id"]
    assert old["outstanding_balance"] == "0.00"


def test_charge_and_receipt_access_is_owner_scoped(client):
    csrf_a, assignment_a, _ = setup_assignment(client, "Owner A")
    charge_a = create_charge(client, csrf_a, assignment_a).json()
    receipt_a = client.post(
        f"/api/v1/rent-charges/{charge_a['id']}/receipts",
        headers={**ORIGIN, "X-CSRF-Token": csrf_a},
        json={"amount": "100.00", "received_date": "2026-10-20"},
    ).json()

    client.cookies.clear()
    csrf_b, assignment_b, _ = setup_assignment(client, "Owner B")
    charge_b = create_charge(client, csrf_b, assignment_b).json()
    assert client.get(
        f"/api/v1/rent-charges/{charge_a['id']}",
        headers={"X-Owner-Id": str(uuid4())},
    ).status_code == 404
    assert client.get(f"/api/v1/rent-charges/{charge_a['id']}/receipts").status_code == 404
    assert client.get(f"/api/v1/assignments/{assignment_a}/rent-charges").status_code == 404
    assert client.post(
        f"/api/v1/rent-charges/{charge_a['id']}/receipts",
        headers={**ORIGIN, "X-CSRF-Token": csrf_b},
        json={"amount": "1.00", "received_date": "2026-10-20"},
    ).status_code == 404
    assert client.post(
        f"/api/v1/rent-receipts/{receipt_a['id']}/reversals",
        headers={**ORIGIN, "X-CSRF-Token": csrf_b},
        json={"amount": "1.00", "reason": "Unauthorized"},
    ).status_code == 404
    assert client.post(
        f"/api/v1/rent-charges/{charge_b['id']}/void",
        headers={**ORIGIN, "X-CSRF-Token": csrf_b},
        json={"reason": "Correct"},
    ).status_code == 200
    assert client.post(
        f"/api/v1/assignments/{assignment_a}/rent-charges",
        headers={**ORIGIN, "X-CSRF-Token": csrf_b},
        json={"period": "2026-11", "due_date": "2026-11-30", "amount": "100.00", "owner_id": str(uuid4())},
    ).status_code == 422


def test_concurrent_receipts_cannot_overpay_and_data_survives_new_clients(client, database_session):
    from app.core.settings import get_settings
    from app.db.models import BoardlySession, RentCharge, RentReceipt, User
    from app.db.session import get_session_factory
    from app.main import app
    from app.core.security import token_digest

    email = f"{uuid4()}@example.test"
    csrf, raw_cookie = register(client, email)
    _, rooms = create_property_with_rooms(client, csrf, "Concurrent house", ("Concurrent room",))
    tenant = create_tenant(client, csrf, "Synthetic concurrent tenant").json()
    assignment = start_assignment(client, csrf, rooms[0]["id"], tenant["id"]).json()
    charge = create_charge(client, csrf, assignment["id"], amount="100.00").json()
    with get_session_factory()() as db:
        user = db.scalar(select(User).where(User.email == email))
        session_record = db.scalar(select(BoardlySession).where(BoardlySession.user_id == user.id))
        owner_user_id = user.id
        assert session_record.token_hash == token_digest(raw_cookie)

    cookie_name = get_settings().session_cookie_name

    def attempt() -> int:
        with TestClient(app, base_url="http://testserver") as browser:
            browser.cookies.set(cookie_name, raw_cookie)
            response = browser.post(
                f"/api/v1/rent-charges/{charge['id']}/receipts",
                headers={**ORIGIN, "X-CSRF-Token": csrf},
                json={"amount": "75.00", "received_date": "2026-10-20"},
            )
            return response.status_code

    with ThreadPoolExecutor(max_workers=2) as pool:
        statuses = list(pool.map(lambda _: attempt(), range(2)))
    assert sorted(statuses) == [201, 409]

    # A fresh client and independent database session see the persisted result.
    with TestClient(app, base_url="http://testserver") as refreshed_browser:
        refreshed_browser.cookies.set(cookie_name, raw_cookie)
        refreshed = refreshed_browser.get(f"/api/v1/rent-charges/{charge['id']}")
        assert refreshed.status_code == 200
        assert refreshed.json()["outstanding_balance"] == "25.00"
        listed = refreshed_browser.get(f"/api/v1/rent-charges/{charge['id']}/receipts")
        assert len(listed.json()["items"]) == 1

    with get_session_factory()() as fresh_db:
        db_charge = fresh_db.get(RentCharge, UUID(charge["id"]))
        receipt_rows = fresh_db.scalars(
            select(RentReceipt).where(RentReceipt.charge_id == db_charge.id)
        ).all()
        assert len(receipt_rows) == 1
        assert db_charge.created_by_user_id == owner_user_id
