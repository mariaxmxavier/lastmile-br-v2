"""Market evidence endpoint and disclosure rules."""

from __future__ import annotations

import pytest

from app import db
from app.market_evidence.domain import is_licensed_open


@pytest.mark.parametrize(
    "text,expected",
    [
        ("CC BY 4.0 (Q11 datasets.csv D09)", True),
        ("MIT", True),
        ("CC0 1.0", True),
        ("CC BY-NC 4.0", False),
        ("contratual", False),
        ("não declarada", False),
        ("Privado", False),
        ("", False),
        (None, False),
    ],
)
def test_is_licensed_open(text, expected):
    assert is_licensed_open(text) is expected


@pytest.mark.parametrize("scenario", ["S01", "S05"])
def test_endpoint_available_in_both_scenarios(client, scenario):
    assert (
        client.post("/api/scenario", json={"scenario_id": scenario}).status_code == 200
    )
    body = client.get("/api/market-evidence").json()
    assert body["scenario_id"] == scenario
    assert body["context_only"] is True
    item = body["items"][0]
    assert item["provenance"] == "real_aggregate"
    assert item["verification_state"] == "reported_by_source"
    assert item["source"]["license_status"].startswith("CC BY 4.0")
    assert item["disclosure"] == "full"
    assert item["value"] == "2.8"


def test_restricted_source_shows_metadata_only(client, db_path):
    connection = db.connect(db_path)
    connection.execute(
        "UPDATE market_sources SET license_status = 'contratual' "
        "WHERE source_id = 'Q11.2-minimal-data:DS01'"
    )
    connection.commit()
    connection.close()
    item = client.get("/api/market-evidence").json()["items"][0]
    assert item["disclosure"] == "metadata_only"
    assert item["value"] is None and item["description"] is None
    assert item["source"]["license_status"] == "contratual"
    assert item["provenance"] == "real_aggregate"


def test_sources_loaded_with_access_and_license(db_path):
    connection = db.connect(db_path)
    assert (
        connection.execute("SELECT COUNT(*) FROM market_sources").fetchone()[0] == 172
    )
