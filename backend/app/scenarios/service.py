"""Scenario state: which research scenario (S01 or S05) is active and its feature flags.

Starting facts (couriers, deliveries, destinations) are identical for every
scenario. Only the feature flags change, and they come from the scenario JSON.
"""

from __future__ import annotations

import sqlite3
from pathlib import Path

from app import db
from app.shared.flags import SCENARIO_IDS, feature_flags, load_scenario
from app.shared.provenance import Provenance


def scenario_state(connection: sqlite3.Connection, dataset_dir: Path) -> dict:
    """Return the active scenario, its operation, and every feature flag."""
    scenario_id = db.get_scenario(connection)
    definition = load_scenario(scenario_id, dataset_dir)
    return {
        "scenario_id": scenario_id,
        "dataset_version": definition["dataset_version"],
        "operation": definition["operation"],
        "purpose": definition["purpose"],
        "features": feature_flags(scenario_id, dataset_dir),
        "available_scenarios": list(SCENARIO_IDS),
        "provenance": Provenance.SYNTHETIC.value,
    }


def switch_scenario(
    connection: sqlite3.Connection, scenario_id: str, dataset_dir: Path
) -> dict:
    """Activate a scenario and return the new state.

    Raises:
        ValueError: if the scenario id is unknown.
    """
    if scenario_id not in SCENARIO_IDS:
        raise ValueError(f"Cenário desconhecido: {scenario_id}")
    db.set_scenario(connection, scenario_id)
    return scenario_state(connection, dataset_dir)


def starting_counts(connection: sqlite3.Connection) -> dict[str, int]:
    """Return row counts of the starting-fact tables, used for parity checks and reset reports."""
    tables = (
        "couriers",
        "sessions",
        "deliveries",
        "destinations",
        "entrances",
        "rewards",
    )
    return {
        table: connection.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]
        for table in tables
    }
