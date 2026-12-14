"""Pydantic models for the scenario endpoints. Shapes are documented in docs/api/contract.md."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict


class Features(BaseModel):
    """Feature flags. ``true`` means the LastMile package feature is enabled for the scenario."""

    model_config = ConfigDict(extra="forbid")

    rewards: bool
    reward_tiers: bool
    cross_platform_earnings_comparison: bool
    collaborative_reports: bool
    assisted_extraction: bool


class ScenarioState(BaseModel):
    """Active scenario returned by ``GET /api/scenario`` and ``POST /api/scenario``."""

    model_config = ConfigDict(extra="forbid")

    scenario_id: Literal["S01", "S05"]
    dataset_version: str
    operation: str
    purpose: str
    features: Features
    available_scenarios: list[Literal["S01", "S05"]]
    provenance: Literal["synthetic"]


class ScenarioSwitchRequest(BaseModel):
    """Body of ``POST /api/scenario``."""

    model_config = ConfigDict(extra="forbid")

    scenario_id: Literal["S01", "S05"]


class StartingCounts(BaseModel):
    """Row counts of the starting facts, identical for S01 and S05."""

    model_config = ConfigDict(extra="forbid")

    couriers: int
    sessions: int
    deliveries: int
    destinations: int
    entrances: int
    rewards: int


class DemoResetResponse(BaseModel):
    """Body of ``POST /api/demo/reset``."""

    model_config = ConfigDict(extra="forbid")

    status: Literal["reset"]
    scenario_id: Literal["S01", "S05"]
    counts: StartingCounts
