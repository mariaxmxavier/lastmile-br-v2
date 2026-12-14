"""Earnings comparison routes, gated by the ``cross_platform_earnings_comparison`` flag."""

from __future__ import annotations

import sqlite3

from fastapi import APIRouter, Depends, HTTPException, Query, Request

from app import db
from app.earnings import domain, repository
from app.shared.guards import require_feature

router = APIRouter(tags=["earnings"])


@router.get(
    "/couriers/{courier_id}/earnings/comparison",
    dependencies=[Depends(require_feature(domain.FEATURE))],
)
def get_earnings_comparison(
    courier_id: str,
    request: Request,
    time_slot: str = Query(default="day", min_length=1, max_length=32),
    connection: sqlite3.Connection = Depends(db.get_connection),
) -> dict:
    """Return the cross-platform comparison, or 422 with the missing items.

    Raises:
        HTTPException: 404 for an unknown courier, 422 for incomplete fixtures.
    """
    if not repository.courier_exists(connection, courier_id):
        raise HTTPException(status_code=404, detail="Entregador não encontrado.")
    sessions, deliveries, observations = repository.load_inputs(
        connection, courier_id, time_slot
    )
    try:
        return domain.build_comparison(
            scenario_id=db.get_scenario(connection),
            courier_id=courier_id,
            time_slot=time_slot,
            dataset_version=repository.load_dataset_version(
                request.app.state.dataset_dir
            ),
            sessions=sessions,
            deliveries=deliveries,
            observations=observations,
        )
    except domain.IncompleteComparison as exc:
        raise HTTPException(
            status_code=422,
            detail={
                "message": domain.INCOMPLETE_MESSAGE,
                "missing": [item.as_dict() for item in exc.missing],
            },
        ) from exc
