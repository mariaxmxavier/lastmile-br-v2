"""Pure rules for simulated rewards (``experimental-v1``).

No HTTP, no SQL, no file access. The tier amounts are read from the S05
scenario definition by the service layer and passed in as a mapping, so this
module only interprets them.

All amounts are integer cents. Rewards are simulated: ``payment_authorization``
is always ``False``.
"""

from __future__ import annotations

from collections.abc import Mapping

from app.shared.money import parse_brl, to_cents
from app.shared.provenance import Provenance

RULES_SCENARIO_ID = "S05"
RULES_SOURCE = "data/dataset/scenarios/S05.json#experimental_reward_rules"
REWARDS_RECORDS = "courier-activity/rewards.csv"

TIER_ORDER: tuple[str, ...] = ("silver", "gold", "platinum")
TIER_LABELS: dict[str, str] = {
    "silver": "Silver",
    "gold": "Gold",
    "platinum": "Platinum",
}

RULE_LABEL = "Regra experimental de recompensa simulada"
ELIGIBILITY_TEXT = (
    "Todas as entregas sintéticas são elegíveis neste exercício funcional."
)
TIER_ASSIGNMENT_TEXT = "Atribuição cíclica por índice do entregador."
TIER_CYCLE_TEXT = (
    "Atribuição cíclica por índice do entregador "
    "(1 → Silver, 2 → Gold, 3 → Platinum, repete)."
)
PAYMENT_AUTHORIZATION = False
SIMULATED_PROVENANCE = Provenance.SYNTHETIC.value


def tier_for_courier_index(index: int) -> str:
    """Return the tier assigned cyclically to a 1-based courier index.

    Args:
        index: 1-based courier index (COU001 is 1).

    Returns:
        ``silver``, ``gold`` or ``platinum``.

    Raises:
        ValueError: if the index is below 1.
    """
    if index < 1:
        raise ValueError(f"Índice de entregador inválido: {index}")
    return TIER_ORDER[(index - 1) % len(TIER_ORDER)]


def amounts_from_rule(rule: Mapping[str, object]) -> dict[str, int]:
    """Return ``{tier: cents}`` from an ``experimental_reward_rules`` mapping.

    Raises:
        ValueError: if a tier amount is missing or is not a valid BRL value.
    """
    raw = rule.get("amount_brl")
    if not isinstance(raw, Mapping):
        raise ValueError("Regra experimental sem valores por nível.")
    missing = [tier for tier in TIER_ORDER if tier not in raw]
    if missing:
        raise ValueError(f"Regra experimental sem valor para: {', '.join(missing)}")
    return {tier: to_cents(parse_brl(str(raw[tier]))) for tier in TIER_ORDER}


def cents_to_amount(cents: int) -> str:
    """Format integer cents as the contract's two-place amount string."""
    if cents < 0:
        raise ValueError(f"Valor de recompensa negativo: {cents}")
    return f"{cents // 100}.{cents % 100:02d}"
