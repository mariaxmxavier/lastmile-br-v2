"""Simulated reward use cases: per-courier detail, tier list, cost total.

Reads the ``rewards`` table and the S05 ``experimental_reward_rules``. Conventional
delivery payments and simulated rewards are kept in separate fields; they are
never summed into one figure. Feature gating happens in the router, not here.
"""

from __future__ import annotations

import sqlite3
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from app.rewards import rules
from app.shared.flags import load_scenario
from app.shared.money import from_cents
from app.shared.provenance import Provenance

_COURIER_DELIVERIES_SQL = """
SELECT d.delivery_id, d.destination_id, d.completed_at,
       d.delivery_payment_cents,
       r.rule_version, r.eligible, r.reward_tier, r.reward_per_delivery_cents
FROM deliveries AS d
LEFT JOIN rewards AS r ON r.delivery_id = d.delivery_id
WHERE d.courier_id = ?
ORDER BY d.started_at, d.delivery_id
"""

_COST_BY_TIER_SQL = """
SELECT r.rule_version, r.reward_tier,
       COUNT(*) AS delivery_count,
       SUM(r.reward_per_delivery_cents) AS total_cents
FROM rewards AS r
JOIN deliveries AS d ON d.delivery_id = r.delivery_id
WHERE r.eligible = 1
GROUP BY r.rule_version, r.reward_tier
ORDER BY r.rule_version, r.reward_tier
"""


_COST_COURIER_COUNT_SQL = """
SELECT COUNT(DISTINCT d.courier_id)
FROM rewards AS r
JOIN deliveries AS d ON d.delivery_id = r.delivery_id
WHERE r.eligible = 1
"""


@dataclass(frozen=True)
class RuleSet:
    """The experimental rule as defined by the S05 scenario file.

    Attributes:
        rule_id: rule version string, for example ``experimental-v1``.
        amounts_cents: amount per eligible delivery for each tier, in cents.
    """

    rule_id: str
    amounts_cents: dict[str, int]


def load_rule_set(dataset_dir: Path) -> RuleSet:
    """Read the experimental rule from ``scenarios/S05.json``.

    Raises:
        ValueError: if the rule block is incomplete.
    """
    definition = load_scenario(rules.RULES_SCENARIO_ID, Path(dataset_dir))
    rule = definition.get("experimental_reward_rules")
    if not isinstance(rule, dict) or "rule_id" not in rule:
        raise ValueError("Cenário S05 sem experimental_reward_rules.")
    return RuleSet(
        rule_id=str(rule["rule_id"]),
        amounts_cents=rules.amounts_from_rule(rule),
    )


def _money(cents: int) -> dict[str, str]:
    return {"amount": rules.cents_to_amount(cents), "currency": "BRL"}


def _reward_for_row(
    row: sqlite3.Row, rule_set: RuleSet
) -> tuple[bool | None, str | None, int | None]:
    """Return ``(eligible, tier, amount_cents)`` for one delivery row.

    Unknown reward rows (no matching ``rewards`` record) stay ``None``. Rows that
    disagree with the S05 rule raise, because the dataset is validated at load.

    Raises:
        ValueError: on a rule version, tier, or amount mismatch.
    """
    if row["eligible"] is None:
        return None, None, None
    if not row["eligible"]:
        return False, None, None
    tier = row["reward_tier"]
    if tier not in rule_set.amounts_cents:
        raise ValueError(f"Nível de recompensa desconhecido: {tier!r}")
    if row["rule_version"] != rule_set.rule_id:
        raise ValueError(
            f"Versão de regra inconsistente em {row['delivery_id']}: {row['rule_version']!r}"
        )
    expected = rule_set.amounts_cents[tier]
    if row["reward_per_delivery_cents"] != expected:
        raise ValueError(
            f"Valor de recompensa inconsistente com a regra em {row['delivery_id']}."
        )
    return True, tier, expected


def courier_exists(connection: sqlite3.Connection, courier_id: str) -> bool:
    """Return whether the courier is in the database."""
    row = connection.execute(
        "SELECT 1 FROM couriers WHERE courier_id = ?", (courier_id,)
    ).fetchone()
    return row is not None


def courier_simulated_rewards(
    connection: sqlite3.Connection,
    courier_id: str,
    scenario_id: str,
    dataset_dir: Path,
) -> dict[str, Any] | None:
    """Return the simulated reward detail for one courier, or ``None`` if unknown."""
    if not courier_exists(connection, courier_id):
        return None
    rule_set = load_rule_set(dataset_dir)
    rows = connection.execute(_COURIER_DELIVERIES_SQL, (courier_id,)).fetchall()

    deliveries: list[dict[str, Any]] = []
    eligible_tiers: set[str] = set()
    conventional_cents = 0
    simulated_cents = 0
    eligible_count = 0

    for row in rows:
        eligible, tier, amount_cents = _reward_for_row(row, rule_set)
        payment_cents = row["delivery_payment_cents"]
        conventional_cents += payment_cents
        if eligible:
            eligible_count += 1
            simulated_cents += amount_cents
            eligible_tiers.add(tier)
        deliveries.append(
            {
                "delivery_id": row["delivery_id"],
                "destination_id": row["destination_id"],
                "completed_at": row["completed_at"],
                "conventional_payment": _money(payment_cents),
                "simulated_reward": {
                    "eligible": eligible,
                    "tier": tier,
                    "amount": (
                        _money(amount_cents) if amount_cents is not None else None
                    ),
                    "rule_version": row["rule_version"],
                    "provenance": rules.SIMULATED_PROVENANCE,
                    "is_simulated": True,
                    "source": {
                        "dataset": rules.REWARDS_RECORDS,
                        "record_id": row["delivery_id"],
                    },
                },
            }
        )

    if len(eligible_tiers) > 1:
        raise ValueError(f"Entregador {courier_id} com mais de um nível de recompensa.")
    courier_tier = next(iter(eligible_tiers), None)
    tier_block = (
        {
            "tier": courier_tier,
            "label": rules.TIER_LABELS[courier_tier],
            "amount_per_delivery": _money(rule_set.amounts_cents[courier_tier]),
            "assignment": rules.TIER_ASSIGNMENT_TEXT,
            "provenance": rules.SIMULATED_PROVENANCE,
        }
        if courier_tier is not None
        else None
    )
    has_deliveries = bool(rows)

    return {
        "scenario_id": scenario_id,
        "courier_id": courier_id,
        "rule": {
            "rule_version": rule_set.rule_id,
            "label": rules.RULE_LABEL,
            "eligibility": rules.ELIGIBILITY_TEXT,
            "payment_authorization": rules.PAYMENT_AUTHORIZATION,
            "provenance": rules.SIMULATED_PROVENANCE,
        },
        "tier": tier_block,
        "conventional_delivery_payment": {
            "label": "Pagamento de entrega convencional (iFood)",
            "total": _money(conventional_cents) if has_deliveries else None,
            "delivery_count": len(rows),
            "provenance": Provenance.SYNTHETIC.value,
            "is_simulated": False,
        },
        "simulated_reward": {
            "label": "Recompensa simulada",
            "total": _money(simulated_cents) if has_deliveries else None,
            "eligible_delivery_count": eligible_count,
            "status": "simulated",
            "provenance": rules.SIMULATED_PROVENANCE,
            "is_simulated": True,
        },
        "deliveries": deliveries,
        "totals": {
            "conventional_payment": (
                _money(conventional_cents) if has_deliveries else None
            ),
            "simulated_reward": {
                "amount": _money(simulated_cents)["amount"] if has_deliveries else None,
                "currency": "BRL",
                "is_simulated": True,
            },
        },
    }


def reward_tiers(dataset_dir: Path) -> dict[str, Any]:
    """Return the three experimental tiers with their seeded criteria."""
    rule_set = load_rule_set(dataset_dir)
    return {
        "rule_version": rule_set.rule_id,
        "tiers": [
            {
                "tier": tier,
                "label": rules.TIER_LABELS[tier],
                "amount_per_delivery": _money(rule_set.amounts_cents[tier]),
                "criteria": {
                    "assignment": rules.TIER_CYCLE_TEXT,
                    "performance_threshold": None,
                },
                "provenance": rules.SIMULATED_PROVENANCE,
                "source": rules.RULES_SOURCE,
            }
            for tier in rules.TIER_ORDER
        ],
    }


def simulated_reward_cost_total(
    connection: sqlite3.Connection, dataset_dir: Path
) -> dict[str, Any]:
    """Return the simulated reward cost summed over all couriers.

    The figure is simulated (experimental-v1), not a payment. This function does
    not check the feature flag; the demo report must only include it when the
    ``rewards`` feature is enabled (never in S01).

    Args:
        connection: open SQLite connection with the seeded schema.
        dataset_dir: research dataset root, used to read the S05 rule.

    Returns:
        A dict with the total, eligible delivery count, per-tier breakdown and
        the simulated labels.

    Raises:
        ValueError: if a rewards row disagrees with the S05 rule.
    """
    rule_set = load_rule_set(dataset_dir)
    rows = connection.execute(_COST_BY_TIER_SQL).fetchall()
    courier_count = connection.execute(_COST_COURIER_COUNT_SQL).fetchone()[0]
    by_tier: list[dict[str, Any]] = []
    total_cents = 0
    eligible_total = 0
    for row in rows:
        tier = row["reward_tier"]
        if tier not in rule_set.amounts_cents:
            raise ValueError(f"Nível de recompensa desconhecido: {tier!r}")
        if row["rule_version"] != rule_set.rule_id:
            raise ValueError(f"Versão de regra inconsistente: {row['rule_version']!r}")
        cents = int(row["total_cents"])
        if cents != rule_set.amounts_cents[tier] * row["delivery_count"]:
            raise ValueError(f"Custo simulado inconsistente para o nível {tier}.")
        total_cents += cents
        eligible_total += row["delivery_count"]
        by_tier.append(
            {
                "rule_version": row["rule_version"],
                "tier": tier,
                "label": rules.TIER_LABELS[tier],
                "eligible_delivery_count": row["delivery_count"],
                "total": _money(cents),
            }
        )
    return {
        "label": "Custo simulado de recompensas (todos os entregadores)",
        "total": _money(total_cents),
        "eligible_delivery_count": eligible_total,
        "courier_count": courier_count,
        "by_tier": by_tier,
        "status": "simulated",
        "provenance": rules.SIMULATED_PROVENANCE,
        "is_simulated": True,
        "payment_authorization": rules.PAYMENT_AUTHORIZATION,
    }
