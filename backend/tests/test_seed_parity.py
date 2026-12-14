"""Seed loader checks and S01/S05 starting-fact parity.

S01 and S05 must begin with identical couriers, deliveries and destinations.
Only the scenario feature flags differ.
"""

from __future__ import annotations

from pathlib import Path

import pytest

from app import db

STARTING_TABLES = (
    "couriers",
    "sessions",
    "deliveries",
    "destinations",
    "entrances",
    "rewards",
)


def _rows(path: Path, sql: str) -> list[tuple]:
    connection = db.connect(path)
    try:
        return [tuple(row) for row in connection.execute(sql)]
    finally:
        connection.close()


@pytest.fixture
def s05_db(tmp_path: Path, dataset_dir: Path) -> Path:
    """A second database seeded identically and switched to S05."""
    path = tmp_path / "s05.db"
    db.reset(path, dataset_dir)
    connection = db.connect(path)
    db.set_scenario(connection, "S05")
    connection.close()
    return path


@pytest.mark.parametrize("table", STARTING_TABLES)
def test_starting_facts_are_identical_across_scenarios(
    db_path: Path, s05_db: Path, table: str
) -> None:
    query = f"SELECT * FROM {table} ORDER BY 1"
    assert _rows(db_path, query) == _rows(s05_db, query)


def test_scenarios_differ_only_in_scenario_state(db_path: Path, s05_db: Path) -> None:
    assert _rows(db_path, "SELECT scenario_id FROM scenario_state") == [("S01",)]
    assert _rows(s05_db, "SELECT scenario_id FROM scenario_state") == [("S05",)]


def test_seeded_counts_match_manifest(db_path: Path) -> None:
    counts = {
        table: _rows(db_path, f"SELECT COUNT(*) FROM {table}")[0][0]
        for table in (
            "couriers",
            "sessions",
            "deliveries",
            "rewards",
            "destinations",
            "entrances",
            "platform_observations",
            "report_facts",
            "reports",
        )
    }
    assert counts == {
        "couriers": 20,
        "sessions": 20,
        "deliveries": 200,
        "rewards": 200,
        "destinations": 30,
        "entrances": 30,
        "platform_observations": 40,
        "report_facts": 100,
        "reports": 100,
    }


def test_every_seeded_row_keeps_valid_provenance(db_path: Path) -> None:
    for table in (
        "couriers",
        "sessions",
        "deliveries",
        "rewards",
        "destinations",
        "entrances",
    ):
        values = _rows(db_path, f"SELECT DISTINCT provenance FROM {table}")
        assert values == [("synthetic",)], table


def test_money_is_stored_as_integer_cents(db_path: Path) -> None:
    first = _rows(
        db_path,
        "SELECT delivery_payment_cents FROM deliveries WHERE delivery_id = 'DEL001'",
    )
    assert first == [(847,)]
    reward = _rows(
        db_path,
        "SELECT reward_tier, reward_per_delivery_cents FROM rewards WHERE delivery_id = 'DEL001'",
    )
    assert reward == [("silver", 50)]


def test_tiers_cycle_silver_gold_platinum_by_courier(db_path: Path) -> None:
    tiers = _rows(
        db_path,
        "SELECT d.courier_id, r.reward_tier, r.reward_per_delivery_cents FROM rewards r "
        "JOIN deliveries d ON d.delivery_id = r.delivery_id "
        "WHERE d.delivery_id IN ('DEL001','DEL011','DEL021') ORDER BY d.delivery_id",
    )
    assert tiers == [
        ("COU001", "silver", 50),
        ("COU002", "gold", 100),
        ("COU003", "platinum", 150),
    ]


def test_foreign_keys_resolve(db_path: Path) -> None:
    connection = db.connect(db_path)
    try:
        assert connection.execute("PRAGMA foreign_key_check").fetchall() == []
    finally:
        connection.close()


def test_reset_is_repeatable(tmp_path: Path, dataset_dir: Path) -> None:
    first = tmp_path / "a.db"
    second = tmp_path / "b.db"
    db.reset(first, dataset_dir)
    db.reset(second, dataset_dir)
    for table in db.TABLES:
        query = f"SELECT * FROM {table} ORDER BY 1"
        assert _rows(first, query) == _rows(second, query), table
