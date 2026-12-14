"""Scenario endpoints, demo reset, and the 404 feature guard (public HTTP seam)."""

from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, Depends, FastAPI
from fastapi.testclient import TestClient

from app import db
from app.scenarios.guards import require_feature

EXPECTED_FEATURES = {
    "rewards",
    "reward_tiers",
    "cross_platform_earnings_comparison",
    "collaborative_reports",
    "assisted_extraction",
}


def test_health_is_ok(client: TestClient) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_default_scenario_is_s01_with_all_features_off(client: TestClient) -> None:
    body = client.get("/api/scenario").json()
    assert body["scenario_id"] == "S01"
    assert body["available_scenarios"] == ["S01", "S05"]
    assert body["provenance"] == "synthetic"
    assert set(body["features"]) == EXPECTED_FEATURES
    assert not any(body["features"].values())


def test_switch_to_s05_enables_the_package(client: TestClient) -> None:
    response = client.post("/api/scenario", json={"scenario_id": "S05"})
    assert response.status_code == 200
    body = response.json()
    assert body["scenario_id"] == "S05"
    assert all(body["features"].values())
    assert client.get("/api/scenario").json()["scenario_id"] == "S05"


def test_switch_back_to_s01_disables_the_package(client: TestClient) -> None:
    client.post("/api/scenario", json={"scenario_id": "S05"})
    body = client.post("/api/scenario", json={"scenario_id": "S01"}).json()
    assert not any(body["features"].values())


def test_unknown_scenario_is_rejected_with_422(client: TestClient) -> None:
    response = client.post("/api/scenario", json={"scenario_id": "S02"})
    assert response.status_code == 422
    assert client.get("/api/scenario").json()["scenario_id"] == "S01"


def test_extra_fields_are_rejected(client: TestClient) -> None:
    response = client.post("/api/scenario", json={"scenario_id": "S05", "features": {}})
    assert response.status_code == 422


def test_demo_reset_returns_to_s01_and_reports_counts(client: TestClient) -> None:
    client.post("/api/scenario", json={"scenario_id": "S05"})
    response = client.post("/api/demo/reset")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "reset"
    assert body["scenario_id"] == "S01"
    assert body["counts"] == {
        "couriers": 20,
        "sessions": 20,
        "deliveries": 200,
        "destinations": 30,
        "entrances": 30,
        "rewards": 200,
    }
    assert client.get("/api/scenario").json()["scenario_id"] == "S01"


def test_reset_discards_runtime_rows_and_rebuilds_identically(
    client: TestClient, db_path: Path, dataset_dir: Path
) -> None:
    # scenario_state is excluded: its updated_at is a wall-clock stamp that
    # legitimately differs between runs. Its scenario_id is checked separately.
    def dump() -> dict[str, list[tuple]]:
        connection = db.connect(db_path)
        try:
            return {
                table: [
                    tuple(row)
                    for row in connection.execute(f"SELECT * FROM {table} ORDER BY 1")
                ]
                for table in db.TABLES
                if table != "scenario_state"
            }
        finally:
            connection.close()

    baseline = dump()
    connection = db.connect(db_path)
    connection.execute(
        "INSERT INTO reports (report_id, origin, destination_id, text, language, "
        "verification_status, provenance) VALUES ('RUN1', 'submitted', 'DST001', 'x', 'pt-BR', "
        "'unverified_report', 'reported')"
    )
    connection.commit()
    connection.close()
    assert dump()["reports"] != baseline["reports"]

    assert client.post("/api/demo/reset").status_code == 200
    assert dump() == baseline


def test_guard_returns_404_with_ptbr_message_when_feature_is_off(
    db_path: Path, dataset_dir: Path
) -> None:
    probe = FastAPI()
    probe.state.db_path = db_path
    probe.state.dataset_dir = dataset_dir
    router = APIRouter()

    @router.get("/probe", dependencies=[Depends(require_feature("rewards"))])
    def probe_route() -> dict[str, str]:
        return {"ok": "yes"}

    probe.include_router(router)
    client = TestClient(probe)

    off = client.get("/probe")
    assert off.status_code == 404
    assert off.json()["detail"] == "Recurso indisponível no cenário S01."

    connection = db.connect(db_path)
    db.set_scenario(connection, "S05")
    connection.close()
    on = client.get("/probe")
    assert on.status_code == 200
    assert on.json() == {"ok": "yes"}
