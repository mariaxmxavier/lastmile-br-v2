"""HTTP routes for scenario selection and the local demo reset."""

from __future__ import annotations

import sqlite3

from fastapi import APIRouter, Depends, HTTPException, Request

from app import db
from app.scenarios import service
from app.scenarios.schemas import (
    DemoResetResponse,
    ScenarioState,
    ScenarioSwitchRequest,
    StartingCounts,
)

router = APIRouter(tags=["scenario"])


@router.get("/scenario", response_model=ScenarioState)
def get_scenario(
    request: Request,
    connection: sqlite3.Connection = Depends(db.get_connection),
) -> dict:
    """Return the active scenario and its feature flags."""
    return service.scenario_state(connection, request.app.state.dataset_dir)


@router.post("/scenario", response_model=ScenarioState)
def switch_scenario(
    body: ScenarioSwitchRequest,
    request: Request,
    connection: sqlite3.Connection = Depends(db.get_connection),
) -> dict:
    """Activate S01 or S05. Starting facts are unchanged; only feature flags differ."""
    try:
        return service.switch_scenario(
            connection, body.scenario_id, request.app.state.dataset_dir
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/demo/reset", response_model=DemoResetResponse)
def reset_demo(request: Request) -> dict:
    """Rebuild the database from the research dataset and return to S01.

    All runtime data (submitted reports, drafts, reviews) is discarded.
    """
    db.reset(request.app.state.db_path, request.app.state.dataset_dir)
    connection = db.connect(request.app.state.db_path)
    try:
        counts = service.starting_counts(connection)
        scenario_id = db.get_scenario(connection)
    finally:
        connection.close()
    return {
        "status": "reset",
        "scenario_id": scenario_id,
        "counts": StartingCounts(**counts).model_dump(),
    }
