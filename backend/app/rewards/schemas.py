"""Pydantic response models for the simulated reward endpoints (V2 contract section 3).

Money is ``{"amount": "0.50", "currency": "BRL"}`` with a two-place string amount.
Unknown values are ``None``, never ``0``.
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel

RewardTierName = Literal["silver", "gold", "platinum"]


class Money(BaseModel):
    """A BRL amount as a two-place string."""

    amount: str
    currency: Literal["BRL"] = "BRL"


class RewardRule(BaseModel):
    """The experimental rule that produced the simulated values."""

    rule_version: str
    label: str
    eligibility: str
    payment_authorization: Literal[False]
    provenance: str


class CourierTier(BaseModel):
    """The tier assigned to a courier's eligible deliveries."""

    tier: RewardTierName
    label: str
    amount_per_delivery: Money
    assignment: str
    provenance: str


class ConventionalPayment(BaseModel):
    """Conventional iFood delivery payments, kept apart from simulated rewards."""

    label: str
    total: Money | None
    delivery_count: int
    provenance: str
    is_simulated: Literal[False]


class SimulatedRewardSummary(BaseModel):
    """The simulated reward total for one courier."""

    label: str
    total: Money | None
    eligible_delivery_count: int
    status: Literal["simulated"]
    provenance: str
    is_simulated: Literal[True]


class RewardSource(BaseModel):
    """Traceable source record for one simulated delivery reward."""

    dataset: str
    record_id: str


class DeliverySimulatedReward(BaseModel):
    """Simulated reward for one delivery, with its rule and tier."""

    eligible: bool | None
    tier: RewardTierName | None
    amount: Money | None
    rule_version: str | None
    provenance: str
    is_simulated: Literal[True]
    source: RewardSource


class DeliveryReward(BaseModel):
    """One delivery: conventional payment and simulated reward side by side."""

    delivery_id: str
    destination_id: str
    completed_at: str
    conventional_payment: Money
    simulated_reward: DeliverySimulatedReward


class SimulatedRewardAmount(BaseModel):
    """Total simulated reward, always labelled as simulated."""

    amount: str | None
    currency: Literal["BRL"] = "BRL"
    is_simulated: Literal[True]


class CourierTotals(BaseModel):
    """Totals. The two amounts are never combined into one figure."""

    conventional_payment: Money | None
    simulated_reward: SimulatedRewardAmount


class CourierSimulatedRewards(BaseModel):
    """Response for ``GET /api/couriers/{courier_id}/simulated-rewards``."""

    scenario_id: str
    courier_id: str
    rule: RewardRule
    tier: CourierTier | None
    conventional_delivery_payment: ConventionalPayment
    simulated_reward: SimulatedRewardSummary
    deliveries: list[DeliveryReward]
    totals: CourierTotals


class TierCriteria(BaseModel):
    """Seeded tier criteria. ``performance_threshold`` is null in the dataset."""

    assignment: str
    performance_threshold: str | None


class RewardTierItem(BaseModel):
    """One experimental tier."""

    tier: RewardTierName
    label: str
    amount_per_delivery: Money
    criteria: TierCriteria
    provenance: str
    source: str


class RewardTiersResponse(BaseModel):
    """Response for ``GET /api/reward-tiers``."""

    rule_version: str
    tiers: list[RewardTierItem]


class SimulatedCostByTier(BaseModel):
    """Simulated cost for one tier across couriers."""

    rule_version: str
    tier: RewardTierName
    label: str
    eligible_delivery_count: int
    total: Money


class SimulatedRewardCost(BaseModel):
    """Simulated reward cost summed over all couriers (demo report)."""

    label: str
    total: Money
    eligible_delivery_count: int
    courier_count: int
    by_tier: list[SimulatedCostByTier]
    status: Literal["simulated"]
    provenance: str
    is_simulated: Literal[True]
    payment_authorization: Literal[False]
