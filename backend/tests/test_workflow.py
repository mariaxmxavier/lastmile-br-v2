"""End-to-end workflow over HTTP: S05 happy path and S01 capability gating.

Uses the same temporary database and TestClient as the other HTTP tests.
Every expected value comes from data/dataset or from the V2 contract.
"""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from app import db

STARTING_TABLES = (
    "couriers",
    "sessions",
    "deliveries",
    "destinations",
    "entrances",
    "rewards",
)

SUBMITTED_TEXT = (
    "Entrei pela lateral. A principal estava fechada. "
    "Código 4321 no portão. Meu nome é Ana Lima, (11) 98765-4321."
)


def _set_scenario(client: TestClient, scenario_id: str) -> dict:
    response = client.post("/api/scenario", json={"scenario_id": scenario_id})
    assert response.status_code == 200, response.text
    return response.json()


def _starting_rows(db_path: Path) -> dict[str, list[tuple]]:
    connection = db.connect(db_path)
    try:
        return {
            table: [
                tuple(row)
                for row in connection.execute(f"SELECT * FROM {table} ORDER BY 1")
            ]
            for table in STARTING_TABLES
        }
    finally:
        connection.close()


def test_s05_full_workflow_over_http(client: TestClient) -> None:
    scenario = _set_scenario(client, "S05")
    assert scenario["scenario_id"] == "S05"
    assert all(scenario["features"].values())

    # Earnings comparison, contract section 2. Values come from the dataset.
    comparison = client.get("/api/couriers/COU001/earnings/comparison?time_slot=day")
    assert comparison.status_code == 200, comparison.text
    platforms = {p["platform"]: p for p in comparison.json()["platforms"]}
    assert platforms["ifood"]["delivery_payment_total"] == {
        "amount": "91.84",
        "currency": "BRL",
    }
    assert platforms["ifood"]["per_hour"]["amount"] == "27.55"

    # Simulated reward detail, contract section 3. Kept separate from payment.
    rewards = client.get("/api/couriers/COU001/simulated-rewards")
    assert rewards.status_code == 200, rewards.text
    body = rewards.json()
    assert body["conventional_delivery_payment"]["total"] == {
        "amount": "91.84",
        "currency": "BRL",
    }
    assert body["simulated_reward"]["is_simulated"] is True
    assert body["rule"]["payment_authorization"] is False
    assert (
        "conventional_payment" in body["totals"]
        and "simulated_reward" in body["totals"]
    )

    tiers = client.get("/api/reward-tiers")
    assert tiers.status_code == 200
    assert tiers.json()["tiers"][0]["criteria"]["performance_threshold"] is None

    # Submit a report with personal data and an access code. Pending until reviewed.
    destinations = client.get("/api/destinations")
    assert destinations.status_code == 200
    assert any(
        d["destination_id"] == "DST001" for d in destinations.json()["destinations"]
    )

    submitted = client.post(
        "/api/reports",
        json={
            "destination_id": "DST001",
            "courier_id": "COU001",
            "delivery_id": None,
            "kind": "entrance",
            "text": SUBMITTED_TEXT,
            "source_date": "2026-11-01",
            "confirm": False,
        },
    )
    assert submitted.status_code == 201, submitted.text
    report = submitted.json()
    report_id = report["report_id"]
    assert report["review"]["status"] == "pending"
    assert report["origin"] == "submitted"

    # Guidance does not publish a pending report yet.
    before = client.get("/api/destinations/DST001/guidance").json()
    assert all(item["report_id"] != report_id for item in before["guidance"])

    # Extraction for submitted text: no research fixture matches, so manual fallback.
    extraction = client.post(
        f"/api/reports/{report_id}/extractions", json={"preferred_mode": "fixture"}
    )
    assert extraction.status_code == 201, extraction.text
    draft = extraction.json()
    assert draft["mode"] == "manual_fallback"
    assert draft["candidate_fields"] == []
    assert {u["field"] for u in draft["unknowns"]} == {
        "entrance",
        "wait_minutes",
        "incident",
        "payment_note",
    }
    draft_id = draft["draft_id"]
    assert client.get(f"/api/drafts/{draft_id}").json()["draft_id"] == draft_id

    # A person corrects the entrance, which publishes the report.
    reviewed = client.post(
        f"/api/drafts/{draft_id}/review",
        json={
            "action": "correct",
            "corrected_fields": [{"field": "entrance", "value": "lateral"}],
        },
    )
    assert reviewed.status_code == 200, reviewed.text
    published = reviewed.json()["published"]
    assert published["report_review_status"] == "confirmed"
    assert published["published_fields"] == {"entrance": "lateral"}
    assert "4321" not in published["text"]
    assert "98765" not in published["text"]

    # A second review of the same draft is a conflict.
    again = client.post(
        f"/api/drafts/{draft_id}/review",
        json={"action": "accept"},
    )
    assert again.status_code == 409

    # Guidance now shows the human-confirmed report, redacted.
    guidance = client.get("/api/destinations/DST001/guidance")
    assert guidance.status_code == 200
    shown = [
        item for item in guidance.json()["guidance"] if item["report_id"] == report_id
    ]
    assert len(shown) == 1
    assert shown[0]["review"]["status"] == "confirmed"
    assert "4321" not in shown[0]["text"]
    assert "98765" not in shown[0]["text"]
    kinds = {r["kind"] for r in shown[0]["redactions"]}
    assert {"personal_data", "access_code"} <= kinds

    # The raw report stays available to the submitter and reviewer.
    raw = client.get(f"/api/reports/{report_id}").json()
    assert raw["review"]["status"] == "confirmed"
    assert draft_id in raw["extraction_drafts"]

    # Reset discards runtime rows and returns to S01.
    reset = client.post("/api/demo/reset")
    assert reset.status_code == 200
    assert reset.json()["scenario_id"] == "S01"
    assert client.get(f"/api/reports/{report_id}").status_code == 404
    assert client.get("/api/scenario").json()["scenario_id"] == "S01"


def test_s01_disables_all_five_capabilities_with_same_starting_facts(
    client: TestClient, db_path: Path
) -> None:
    s05_scenario = _set_scenario(client, "S05")
    assert all(s05_scenario["features"].values())
    s05_rows = _starting_rows(db_path)

    s01 = _set_scenario(client, "S01")
    assert s01["operation"] == "conventional_ifood"
    assert not any(s01["features"].values())
    assert _starting_rows(db_path) == s05_rows

    detail = "Recurso indisponível no cenário S01."
    gated = [
        client.get("/api/couriers/COU001/earnings/comparison?time_slot=day"),
        client.get("/api/couriers/COU001/simulated-rewards"),
        client.get("/api/reward-tiers"),
        client.get("/api/destinations/DST001/guidance"),
        client.post(
            "/api/reports",
            json={
                "destination_id": "DST001",
                "courier_id": "COU001",
                "kind": "entrance",
                "text": "Entrada pela lateral.",
            },
        ),
        client.get("/api/drafts/DRF-0001"),
    ]
    for response in gated:
        assert response.status_code == 404, response.text
        assert response.json()["detail"] == detail

    extraction = client.post(
        "/api/reports/RPT-0001/extractions", json={"preferred_mode": "fixture"}
    )
    assert extraction.status_code == 404
    assert extraction.json()["detail"] == detail


def test_s01_and_s05_share_seeded_report_rows(
    client: TestClient, db_path: Path
) -> None:
    _set_scenario(client, "S05")
    s05 = _starting_rows(db_path)
    _set_scenario(client, "S01")
    assert _starting_rows(db_path) == s05
    assert len(s05["deliveries"]) == 200
    assert len(s05["couriers"]) == 20
