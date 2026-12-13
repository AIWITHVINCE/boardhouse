from __future__ import annotations

from datetime import date, datetime, timezone
from uuid import uuid4

from test_auth_api import ORIGIN, create_property, create_room, register
from test_tenants_assignments_api import create_tenant, start_assignment


def create_owner_property(client, suffix: str, csrf: str) -> tuple[dict, dict]:
    property_response = create_property(client, f"Finance property {suffix}", csrf)
    assert property_response.status_code == 201, property_response.text
    property_id = property_response.json()["id"]
    room_response = create_room(client, property_id, csrf, name="Finance room", rent_amount="1000.00")
    assert room_response.status_code == 201, room_response.text
    return property_response.json(), room_response.json()


def test_income_expense_replacements_dashboard_and_audit_are_owner_scoped(client):
    csrf_a, _ = register(client, f"{uuid4()}@example.test")
    property_a, room_a = create_owner_property(client, "A", csrf_a)
    headers_a = {**ORIGIN, "X-CSRF-Token": csrf_a}

    income_original = client.post(
        f"/api/v1/properties/{property_a['id']}/income",
        headers=headers_a,
        json={"amount": "500.00", "received_date": "2026-10-09", "category": "Other", "description": "Synthetic original"},
    )
    assert income_original.status_code == 201, income_original.text
    assert client.post(
        f"/api/v1/income/{income_original.json()['id']}/void",
        headers=headers_a,
        json={"reason": "Synthetic correction"},
    ).status_code == 200
    income_replacement = client.post(
        f"/api/v1/properties/{property_a['id']}/income",
        headers=headers_a,
        json={
            "amount": "800.00",
            "received_date": "2026-10-10",
            "category": "Other",
            "replacement_for_id": income_original.json()["id"],
        },
    )
    assert income_replacement.status_code == 201, income_replacement.text
    assert income_replacement.json()["predecessor_entry_id"] == income_original.json()["id"]
    assert client.get(f"/api/v1/properties/{property_a['id']}/income").json()["items"][0]["id"] == income_replacement.json()["id"]

    expense_original = client.post(
        f"/api/v1/properties/{property_a['id']}/expenses",
        headers=headers_a,
        json={"amount": "300.00", "paid_date": "2026-10-11", "category": "Repair"},
    )
    assert expense_original.status_code == 201, expense_original.text
    assert client.post(
        f"/api/v1/expenses/{expense_original.json()['id']}/void",
        headers=headers_a,
        json={"reason": "Synthetic receipt correction"},
    ).status_code == 200
    expense_replacement = client.post(
        f"/api/v1/properties/{property_a['id']}/expenses",
        headers=headers_a,
        json={
            "amount": "250.00",
            "paid_date": "2026-10-12",
            "category": "Repair",
            "replacement_for_id": expense_original.json()["id"],
        },
    )
    assert expense_replacement.status_code == 201
    assert expense_replacement.json()["predecessor_expense_id"] == expense_original.json()["id"]

    tenant = create_tenant(client, csrf_a, "Synthetic financial tenant").json()
    assignment = start_assignment(client, csrf_a, room_a["id"], tenant["id"]).json()
    charge = client.post(
        f"/api/v1/assignments/{assignment['id']}/rent-charges",
        headers=headers_a,
        json={"period": "2026-10", "due_date": "2026-10-20", "amount": "1000.00"},
    )
    assert charge.status_code == 201, charge.text
    charge_id = charge.json()["id"]
    charge_created_on = datetime.fromisoformat(charge.json()["created_at"]).astimezone(timezone.utc).date()
    assert client.post(
        f"/api/v1/rent-charges/{charge_id}/receipts",
        headers=headers_a,
        json={"amount": "400.00", "received_date": "2026-10-10"},
    ).status_code == 201
    receipt_id = client.get(f"/api/v1/rent-charges/{charge_id}/receipts").json()["items"][0]["id"]
    reversal = client.post(
        f"/api/v1/rent-receipts/{receipt_id}/reversals",
        headers=headers_a,
        json={"amount": "50.00", "reason": "Synthetic cash correction"},
    )
    assert reversal.status_code == 201
    reversal_recorded_on = datetime.fromisoformat(reversal.json()["reversed_at"]).astimezone(timezone.utc).date()

    report_start = min(date(2026, 10, 1), charge_created_on, reversal_recorded_on)
    report_end = max(date(2026, 10, 24), charge_created_on, reversal_recorded_on)
    summary = client.get(
        f"/api/v1/dashboard/summary?from={report_start.isoformat()}&to={report_end.isoformat()}"
    ).json()
    assert summary["basis"] == "cash"
    assert summary["currency"] == "PHP"
    assert summary["rooms"] == {"total": 1, "occupied": 1}
    assert summary["rent_charges_due"] == "1000.00"
    assert summary["rent_received_net"] == "350.00"
    assert summary["other_income_received"] == "800.00"
    assert summary["expenses_paid"] == "250.00"
    assert summary["outstanding_as_of_end"] == "650.00"
    assert summary["overdue_as_of_end"] == "650.00"
    assert summary["net_cash_result"] == "900.00"
    property_summary = client.get(
        f"/api/v1/dashboard/summary?from={report_start.isoformat()}&to={report_end.isoformat()}&property_id={property_a['id']}"
    )
    assert property_summary.status_code == 200
    assert property_summary.json()["rooms"] == {"total": 1, "occupied": 1}
    assert property_summary.json()["net_cash_result"] == "900.00"
    recent_payments = client.get(
        f"/api/v1/dashboard/recent-payments?property_id={property_a['id']}"
    )
    assert recent_payments.status_code == 200
    assert recent_payments.json()["items"][0]["received_date"] == "2026-10-10"
    assert recent_payments.json()["items"][0]["net_amount"] == "350.00"
    historical_summary = client.get("/api/v1/dashboard/summary?from=2026-10-01&to=2026-10-23").json()
    assert historical_summary["other_income_received"] == "1300.00"
    assert historical_summary["expenses_paid"] == "550.00"
    assert client.get("/api/v1/dashboard/summary?from=2026-10-25&to=2026-10-24").status_code == 422

    financial_report = client.get(
        f"/api/v1/reports/financial?from={report_start.isoformat()}&to={report_end.isoformat()}&property_id={property_a['id']}"
    )
    assert financial_report.status_code == 200
    assert financial_report.json()["totals"] == {
        "rent_received": "350.00",
        "other_income": "800.00",
        "total_income": "1150.00",
        "expenses": "250.00",
        "net_cash_result": "900.00",
    }
    assert financial_report.json()["period_breakdown"]
    assert client.get(
        f"/api/v1/reports/financial.csv?from={report_start.isoformat()}&to={report_end.isoformat()}&property_id={property_a['id']}"
    ).headers["content-type"].startswith("text/csv")
    occupancy_report = client.get(
        f"/api/v1/reports/occupancy?from={report_start.isoformat()}&to={report_end.isoformat()}&property_id={property_a['id']}"
    )
    assert occupancy_report.status_code == 200
    assert occupancy_report.json()["items"] == [{
        "property_id": property_a["id"],
        "property_name": property_a["name"],
        "total_rooms": 1,
        "occupied_rooms": 1,
        "available_rooms": 0,
        "occupancy_rate": "100.00",
    }]

    events = client.get(f"/api/v1/audit-events?entity_type=income_entry&entity_id={income_original.json()['id']}").json()["items"]
    assert {event["action"] for event in events} >= {"income_entry_created", "income_entry_voided"}

    client.cookies.clear()
    csrf_b, _ = register(client, f"{uuid4()}@example.test")
    property_b, _ = create_owner_property(client, "B", csrf_b)
    income_b = client.post(
        f"/api/v1/properties/{property_b['id']}/income",
        headers={**ORIGIN, "X-CSRF-Token": csrf_b},
        json={"amount": "9900.00", "received_date": "2026-10-15", "category": "Other"},
    )
    assert income_b.status_code == 201
    assert client.get(f"/api/v1/properties/{property_a['id']}/income").status_code == 404
    assert client.get(f"/api/v1/properties/{property_a['id']}/expenses").status_code == 404
    assert client.get(
        f"/api/v1/reports/financial?from=2026-10-01&to=2026-10-24&property_id={property_a['id']}"
    ).status_code == 404
    assert client.post(
        f"/api/v1/income/{income_original.json()['id']}/void",
        headers={**ORIGIN, "X-CSRF-Token": csrf_b},
        json={"reason": "Cross-owner write attempt"},
    ).status_code == 404
    assert client.get(f"/api/v1/audit-events?entity_id={income_original.json()['id']}").json()["items"] == []
    assert client.get("/api/v1/audit-events").json()["items"]
    assert client.get("/api/v1/dashboard/summary?from=2026-10-01&to=2026-10-24").json()["other_income_received"] == "9900.00"


def test_income_expense_validation_cross_owner_writes_and_audit(client):
    csrf_a, _ = register(client, f"{uuid4()}@example.test")
    property_a, _ = create_owner_property(client, "Validation A", csrf_a)
    client.cookies.clear()
    csrf_b, _ = register(client, f"{uuid4()}@example.test")
    headers_b = {**ORIGIN, "X-CSRF-Token": csrf_b}
    invalid = client.post(
        f"/api/v1/properties/{property_a['id']}/income",
        headers=headers_b,
        json={"amount": "10.00", "received_date": "2026-10-01", "category": "Other"},
    )
    assert invalid.status_code == 404
    assert client.post(
        f"/api/v1/properties/{property_a['id']}/expenses",
        headers=headers_b,
        json={"amount": "10.00", "paid_date": "2026-10-01", "category": "Utilities"},
    ).status_code == 404
    own_property, _ = create_owner_property(client, "Validation B", csrf_b)
    assert client.post(
        f"/api/v1/properties/{own_property['id']}/income",
        headers=headers_b,
        json={"amount": "1.001", "received_date": "2026-10-01", "category": "Other"},
    ).status_code == 422
    assert client.post(
        f"/api/v1/properties/{own_property['id']}/expenses",
        headers=headers_b,
        json={"amount": "-1.00", "paid_date": "2026-10-01", "category": "Utilities"},
    ).status_code == 422
    assert client.post(
        f"/api/v1/properties/{own_property['id']}/expenses",
        headers=headers_b,
        json={"amount": "1.00", "paid_date": "2026-10-01", "category": "  "},
    ).status_code == 422
