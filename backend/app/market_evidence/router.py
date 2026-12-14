"""Market evidence route. Always available (S01 and S05): it is context, not a feature."""

from __future__ import annotations

import sqlite3

from fastapi import APIRouter, Depends

from app import db
from app.market_evidence.domain import is_licensed_open

router = APIRouter(tags=["market-evidence"])

_QUERY = (
    "SELECT e.*, s.name AS s_name, s.origin AS s_origin, s.date_or_period AS s_period, "
    "s.geography AS s_geography, s.granularity AS s_granularity, s.access AS s_access, "
    "s.license_status AS s_license, s.restrictions AS s_restrictions, "
    "s.catalog_path AS s_catalog FROM market_evidence e "
    "JOIN market_sources s ON s.source_id = e.source_id ORDER BY e.evidence_id"
)


def _item(row: sqlite3.Row) -> dict:
    full = is_licensed_open(row["s_license"])
    return {
        "evidence_id": row["evidence_id"],
        "source": {
            "source_id": row["source_id"],
            "name": row["s_name"],
            "origin": row["s_origin"],
            "date_or_period": row["s_period"],
            "geography": row["s_geography"],
            "granularity": row["s_granularity"],
            "access": row["s_access"],
            "license_status": row["s_license"],
            "restrictions": row["s_restrictions"],
            "catalog_path": row["s_catalog"],
        },
        "disclosure": "full" if full else "metadata_only",
        "description": row["description"] if full else None,
        "value": row["value"] if full else None,
        "unit": row["unit"] if full else None,
        "period": row["period"],
        "scope": row["scope"] if full else None,
        "platform": row["platform"],
        "provenance": row["provenance"],
        "verification_state": row["verification_state"],
        "reference": row["reference"],
    }


@router.get("/market-evidence")
def list_market_evidence(
    connection: sqlite3.Connection = Depends(db.get_connection),
) -> dict:
    """Return evidence rows with source metadata; restricted sources hide the value."""
    items = [_item(r) for r in connection.execute(_QUERY).fetchall()]
    return {
        "scenario_id": db.get_scenario(connection),
        "context_only": True,
        "items": items,
    }
