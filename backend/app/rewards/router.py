"""Simulated reward routes (V2 contract section 3).

- ``GET /api/couriers/{courier_id}/simulated-rewards`` is gated by ``rewards``.
- ``GET /api/reward-tiers`` is gated by ``reward_tiers``.

Disabled features return 404 with the scenario-specific pt-BR detail from the guard.
"""

from __future__ import annotations

import sqlite3

from fastapi import APIRouter, Depends, HTTPException, Request

from app import db
from app.rewards import service
from app.rewards.schemas import CourierSimulatedRewards, RewardTiersResponse
from app.shared.guards import require_feature

router = APIRouter(tags=["rewards"])


@router.get(
    "/couriers/{courier_id}/simulated-rewards",
    response_model=CourierSimulatedRewards,
    dependencies=[Depends(require_feature("rewards"))],
)
def get_courier_simulated_rewards(
    courier_id: str,
    request: Request,
    connection: sqlite3.Connection = Depends(db.get_connection),
) -> dict:
    """Return conventional payments and simulated rewards for one courier."""
    scenario_id = db.get_scenario(connection)
    body = service.courier_simulated_rewards(
        connection, courier_id, scenario_id, request.app.state.dataset_dir
    )
    if body is None:
        raise HTTPException(status_code=404, detail="Entregador não encontrado.")
    return body


@router.get(
    "/reward-tiers",
    response_model=RewardTiersResponse,
    dependencies=[Depends(require_feature("reward_tiers"))],
)
def get_reward_tiers(request: Request) -> dict:
    """Return the Silver, Gold and Platinum tiers with their seeded criteria."""
    return service.reward_tiers(request.app.state.dataset_dir)
