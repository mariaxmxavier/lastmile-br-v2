"""SQLite reads for the earnings comparison. Builds domain records; no business rules."""

from __future__ import annotations

import json
import sqlite3
from pathlib import Path

from app.earnings.domain import DeliveryRecord, ObservationRecord, SessionRecord
from app.shared.money import from_cents


def courier_exists(connection: sqlite3.Connection, courier_id: str) -> bool:
    """Return whether the courier is in the database."""
    row = connection.execute(
        "SELECT 1 FROM couriers WHERE courier_id = ?", (courier_id,)
    ).fetchone()
    return row is not None


def load_inputs(
    connection: sqlite3.Connection, courier_id: str, time_slot: str
) -> tuple[list[SessionRecord], list[DeliveryRecord], list[ObservationRecord]]:
    """Load sessions, deliveries and platform observations for one courier.

    Sessions and observations are filtered to ``time_slot``. Deliveries are
    filtered later, by session, in the domain layer.
    """
    sessions = [
        SessionRecord(
            session_id=row["session_id"],
            courier_id=row["courier_id"],
            started_at=row["started_at"],
            ended_at=row["ended_at"],
            working_time_min=row["working_time_min"],
            time_slot=row["time_slot"],
            provenance=row["provenance"],
        )
        for row in connection.execute(
            "SELECT session_id, courier_id, started_at, ended_at, working_time_min, "
            "time_slot, provenance FROM sessions "
            "WHERE courier_id = ? AND time_slot = ? ORDER BY session_id",
            (courier_id, time_slot),
        )
    ]
    deliveries = [
        DeliveryRecord(
            delivery_id=row["delivery_id"],
            courier_id=row["courier_id"],
            session_id=row["session_id"],
            payment=from_cents(row["delivery_payment_cents"]),
            provenance=row["provenance"],
        )
        for row in connection.execute(
            "SELECT delivery_id, courier_id, session_id, delivery_payment_cents, "
            "provenance FROM deliveries WHERE courier_id = ? ORDER BY delivery_id",
            (courier_id,),
        )
    ]
    observations = [
        ObservationRecord(
            observation_id=row["observation_id"],
            courier_id=row["courier_id"],
            platform=row["platform"],
            payment=from_cents(row["delivery_payment_cents"]),
            time_slot=row["time_slot"],
            working_time_min=row["working_time_min"],
            claim_status=row["claim_status"],
            provenance=row["provenance"],
        )
        for row in connection.execute(
            "SELECT observation_id, courier_id, platform, delivery_payment_cents, "
            "time_slot, working_time_min, claim_status, provenance "
            "FROM platform_observations WHERE courier_id = ? AND time_slot = ? "
            "ORDER BY observation_id",
            (courier_id, time_slot),
        )
    ]
    return sessions, deliveries, observations


def load_dataset_version(dataset_dir: Path) -> str:
    """Return ``dataset_version`` from the vendored ``manifest.json``."""
    manifest = json.loads(
        (Path(dataset_dir) / "manifest.json").read_text(encoding="utf-8")
    )
    return str(manifest["dataset_version"])
