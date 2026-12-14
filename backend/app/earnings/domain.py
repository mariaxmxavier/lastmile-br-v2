"""Cross-platform earnings comparison: pure domain rules.

No HTTP, SQL or file access happens here. Inputs are plain records; the
repository module builds them from SQLite. A comparison is either complete or
rejected with a list of what is missing. Incomplete data is never imputed.

Equivalent-basis formula (derived): ``per_hour = total * 60 / working_time_min``,
rounded half-up to cents, with exact ``Decimal`` arithmetic.
"""

from __future__ import annotations

from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal, localcontext

from app.shared.money import CENT, ZERO
from app.shared.provenance import Provenance

FEATURE = "cross_platform_earnings_comparison"
CURRENCY = "BRL"

IFOOD_PLATFORM = "ifood"
IFOOD_LABEL = "iFood"
IFOOD_DATASET = "courier-activity/deliveries.csv"
IFOOD_CLAIM_STATUS = "synthetic_recorded"

OBSERVATION_DATASET = "courier-activity/platform-observations.csv"
OBSERVATION_CLAIM_STATUS = "synthetic_reported"
OBSERVED_PLATFORMS: tuple[tuple[str, str], ...] = (
    ("fictional_platform_a", "Plataforma A (fictícia)"),
    ("fictional_platform_b", "Plataforma B (fictícia)"),
)

COMPARISON_LABEL = "Valor por hora trabalhada (base equivalente)"
COMPARISON_FORMULA = "total * 60 / working_time_min"
UNMEASURED: tuple[str, ...] = (
    "contribution_margin",
    "incremental_orders",
    "retention_d30",
)
DISCLAIMER = "Dados sintéticos para teste funcional. Não representa ganhos reais."
INCOMPLETE_MESSAGE = "Dados insuficientes para comparar ganhos neste turno."


@dataclass(frozen=True)
class SessionRecord:
    """One courier session (working time in whole minutes, ``None`` if unknown)."""

    session_id: str
    courier_id: str
    started_at: str
    ended_at: str
    working_time_min: int | None
    time_slot: str
    provenance: str


@dataclass(frozen=True)
class DeliveryRecord:
    """One iFood delivery row. ``payment`` is ``None`` when the amount is unknown."""

    delivery_id: str
    courier_id: str
    session_id: str
    payment: Decimal | None
    provenance: str


@dataclass(frozen=True)
class ObservationRecord:
    """One reported platform observation. ``payment`` is ``None`` when unknown."""

    observation_id: str
    courier_id: str
    platform: str
    payment: Decimal | None
    time_slot: str
    working_time_min: int | None
    claim_status: str
    provenance: str


@dataclass(frozen=True)
class MissingItem:
    """One reason a comparison cannot be presented. ``platform`` is ``None`` for session-level gaps."""

    platform: str | None
    reason: str

    def as_dict(self) -> dict[str, str | None]:
        """Return the JSON shape used in the 422 response."""
        return {"platform": self.platform, "reason": self.reason}


class IncompleteComparison(Exception):
    """Raised when the fixtures do not satisfy every completeness rule."""

    def __init__(self, missing: Sequence[MissingItem]) -> None:
        super().__init__(INCOMPLETE_MESSAGE)
        self.missing: tuple[MissingItem, ...] = tuple(missing)


def per_hour(total: Decimal, working_time_min: int) -> Decimal:
    """Normalize a total to BRL per working hour, rounded half-up to cents.

    Raises:
        ValueError: if ``working_time_min`` is not positive.
    """
    if working_time_min <= 0:
        raise ValueError("Tempo trabalhado deve ser positivo.")
    with localcontext() as context:
        context.prec = 50
        value = total * 60 / Decimal(working_time_min)
    return value.quantize(CENT, rounding=ROUND_HALF_UP)


def money_json(amount: Decimal) -> dict[str, str]:
    """Return the contract money object with exactly two decimal places."""
    return {"amount": format(amount.quantize(CENT), "f"), "currency": CURRENCY}


def _per_hour_json(total: Decimal, working_time_min: int) -> dict[str, str]:
    value = per_hour(total, working_time_min)
    return {
        "amount": format(value, "f"),
        "currency": CURRENCY,
        "provenance": Provenance.DERIVED.value,
    }


def _single_provenance(labels: Iterable[str]) -> str | None:
    """Return the one provenance shared by all rows, or ``None`` if they disagree."""
    values = set(labels)
    if len(values) != 1:
        return None
    return values.pop()


def _select_session(
    sessions: Iterable[SessionRecord],
    courier_id: str,
    time_slot: str,
    missing: list[MissingItem],
) -> SessionRecord | None:
    in_scope = [
        s for s in sessions if s.courier_id == courier_id and s.time_slot == time_slot
    ]
    if not in_scope:
        missing.append(MissingItem(None, f"Sem sessão para o turno {time_slot}."))
        return None
    if len(in_scope) > 1:
        missing.append(
            MissingItem(None, f"Mais de uma sessão para o turno {time_slot}.")
        )
        return None
    session = in_scope[0]
    if session.working_time_min is None or session.working_time_min <= 0:
        missing.append(
            MissingItem(
                None, f"Sessão sem tempo trabalhado válido no turno {time_slot}."
            )
        )
        return None
    return session


def _ifood_block(
    session: SessionRecord | None,
    deliveries: Iterable[DeliveryRecord],
    courier_id: str,
    time_slot: str,
    missing: list[MissingItem],
) -> dict | None:
    if session is None:
        missing.append(
            MissingItem(IFOOD_PLATFORM, f"Sem sessão válida para o turno {time_slot}.")
        )
        return None
    rows = [
        d
        for d in deliveries
        if d.courier_id == courier_id and d.session_id == session.session_id
    ]
    if not rows:
        missing.append(
            MissingItem(
                IFOOD_PLATFORM, f"Sem entrega com pagamento para o turno {time_slot}."
            )
        )
        return None
    if any(d.payment is None for d in rows):
        missing.append(
            MissingItem(IFOOD_PLATFORM, "Entrega sem valor de pagamento registrado.")
        )
        return None
    provenance = _single_provenance(d.provenance for d in rows)
    if provenance is None:
        missing.append(
            MissingItem(IFOOD_PLATFORM, "Proveniência inconsistente nas entregas.")
        )
        return None
    total = sum((d.payment for d in rows if d.payment is not None), ZERO)
    working_time = session.working_time_min
    assert working_time is not None  # guaranteed by _select_session
    return {
        "platform": IFOOD_PLATFORM,
        "label": IFOOD_LABEL,
        "provenance": provenance,
        "claim_status": IFOOD_CLAIM_STATUS,
        "source": {
            "dataset": IFOOD_DATASET,
            "record_ids": sorted(d.delivery_id for d in rows),
        },
        "coverage": {
            "time_slot": time_slot,
            "working_time_min": working_time,
            "period_start": session.started_at,
            "period_end": session.ended_at,
            "delivery_count": len(rows),
            "observation_count": 0,
        },
        "delivery_payment_total": money_json(total),
        "per_hour": _per_hour_json(total, working_time),
    }


def _observed_block(
    platform: str,
    label: str,
    observations: Iterable[ObservationRecord],
    courier_id: str,
    time_slot: str,
    missing: list[MissingItem],
) -> dict | None:
    # Only observations with positive working time count toward coverage (rule 4).
    rows = [
        o
        for o in observations
        if o.courier_id == courier_id
        and o.platform == platform
        and o.time_slot == time_slot
        and o.working_time_min is not None
        and o.working_time_min > 0
    ]
    if not rows:
        missing.append(
            MissingItem(
                platform,
                f"Sem observação com tempo trabalhado para o turno {time_slot}.",
            )
        )
        return None
    if any(o.payment is None for o in rows):
        missing.append(MissingItem(platform, "Observação sem valor de pagamento."))
        return None
    if any(o.claim_status != OBSERVATION_CLAIM_STATUS for o in rows):
        missing.append(MissingItem(platform, "Status de declaração inesperado."))
        return None
    provenance = _single_provenance(o.provenance for o in rows)
    if provenance is None:
        missing.append(
            MissingItem(platform, "Proveniência inconsistente nas observações.")
        )
        return None
    total = sum((o.payment for o in rows if o.payment is not None), ZERO)
    working_time = sum(o.working_time_min or 0 for o in rows)
    return {
        "platform": platform,
        "label": label,
        "provenance": provenance,
        "claim_status": OBSERVATION_CLAIM_STATUS,
        "source": {
            "dataset": OBSERVATION_DATASET,
            "record_ids": sorted(o.observation_id for o in rows),
        },
        "coverage": {
            "time_slot": time_slot,
            "working_time_min": working_time,
            "period_start": None,
            "period_end": None,
            "delivery_count": None,
            "observation_count": len(rows),
        },
        "delivery_payment_total": money_json(total),
        "per_hour": _per_hour_json(total, working_time),
    }


def build_comparison(
    *,
    scenario_id: str,
    courier_id: str,
    time_slot: str,
    dataset_version: str,
    sessions: Iterable[SessionRecord],
    deliveries: Iterable[DeliveryRecord],
    observations: Iterable[ObservationRecord],
) -> dict:
    """Validate completeness and build the comparison payload for one courier and slot.

    Rules (contract section 2): exactly one session in the slot with positive
    working time; iFood deliveries in that session with payments; at least one
    positive-time observation per observed platform; non-null payments everywhere.

    Raises:
        IncompleteComparison: with every missing item. No partial result is returned.
    """
    missing: list[MissingItem] = []
    session = _select_session(sessions, courier_id, time_slot, missing)
    ifood = _ifood_block(session, deliveries, courier_id, time_slot, missing)
    observed_rows = list(observations)
    observed = [
        _observed_block(platform, label, observed_rows, courier_id, time_slot, missing)
        for platform, label in OBSERVED_PLATFORMS
    ]
    if missing or ifood is None or any(block is None for block in observed):
        raise IncompleteComparison(missing)

    platforms = [ifood, *(block for block in observed if block is not None)]
    return {
        "scenario_id": scenario_id,
        "courier_id": courier_id,
        "time_slot": time_slot,
        "dataset_version": dataset_version,
        "comparison_basis": {
            "label": COMPARISON_LABEL,
            "formula": COMPARISON_FORMULA,
            "provenance": Provenance.DERIVED.value,
        },
        "platforms": platforms,
        "status": "complete",
        "unmeasured": list(UNMEASURED),
        "disclaimer": DISCLAIMER,
    }
