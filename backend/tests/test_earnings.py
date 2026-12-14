"""Earnings comparison: pure completeness rules and the public HTTP seam."""

from __future__ import annotations

from decimal import Decimal
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import db
from app.earnings import domain
from app.earnings.domain import (
    DeliveryRecord,
    IncompleteComparison,
    ObservationRecord,
    SessionRecord,
)

DAY_PAYMENTS = [
    "8.47",
    "9.56",
    "9.75",
    "8.37",
    "9.00",
    "9.00",
    "9.00",
    "9.00",
    "9.00",
    "10.69",
]
REASON_NO_OBSERVATION = "Sem observação com tempo trabalhado para o turno day."


def _session(**overrides: object) -> SessionRecord:
    values: dict[str, object] = {
        "session_id": "SES001",
        "courier_id": "COU001",
        "started_at": "2026-11-01T10:00:00",
        "ended_at": "2026-11-01T13:20:00",
        "working_time_min": 200,
        "time_slot": "day",
        "provenance": "synthetic",
    }
    values.update(overrides)
    return SessionRecord(**values)  # type: ignore[arg-type]


def _deliveries() -> list[DeliveryRecord]:
    return [
        DeliveryRecord(
            delivery_id=f"DEL{index:03d}",
            courier_id="COU001",
            session_id="SES001",
            payment=Decimal(amount),
            provenance="synthetic",
        )
        for index, amount in enumerate(DAY_PAYMENTS, start=1)
    ]


def _observation(
    platform: str, amount: str | None, **overrides: object
) -> ObservationRecord:
    values: dict[str, object] = {
        "observation_id": f"OBS-{platform}",
        "courier_id": "COU001",
        "platform": platform,
        "payment": None if amount is None else Decimal(amount),
        "time_slot": "day",
        "working_time_min": 20,
        "claim_status": "synthetic_reported",
        "provenance": "synthetic",
    }
    values.update(overrides)
    return ObservationRecord(**values)  # type: ignore[arg-type]


def _complete_observations() -> list[ObservationRecord]:
    return [
        _observation("fictional_platform_a", "7.81", observation_id="OBS0011"),
        _observation("fictional_platform_b", "8.48", observation_id="OBS0012"),
    ]


def _build(
    sessions: list[SessionRecord] | None = None,
    deliveries: list[DeliveryRecord] | None = None,
    observations: list[ObservationRecord] | None = None,
) -> dict:
    return domain.build_comparison(
        scenario_id="S05",
        courier_id="COU001",
        time_slot="day",
        dataset_version="1.0.0",
        sessions=[_session()] if sessions is None else sessions,
        deliveries=_deliveries() if deliveries is None else deliveries,
        observations=_complete_observations() if observations is None else observations,
    )


def _missing(**kwargs: object) -> list[tuple[str | None, str]]:
    with pytest.raises(IncompleteComparison) as excinfo:
        _build(**kwargs)  # type: ignore[arg-type]
    return [(item.platform, item.reason) for item in excinfo.value.missing]


# --- per-hour normalization (exact Decimal, half-up to cents) ---


def test_per_hour_matches_contract_example_values() -> None:
    assert domain.per_hour(Decimal("91.84"), 200) == Decimal("27.55")
    assert domain.per_hour(Decimal("7.81"), 20) == Decimal("23.43")
    assert domain.per_hour(Decimal("8.48"), 20) == Decimal("25.44")


def test_per_hour_rounds_half_up_to_cents() -> None:
    assert domain.per_hour(Decimal("0.01"), 120) == Decimal("0.01")
    assert domain.per_hour(Decimal("10.00"), 7) == Decimal("85.71")


def test_per_hour_rejects_non_positive_time() -> None:
    with pytest.raises(ValueError):
        domain.per_hour(Decimal("1.00"), 0)


# --- complete comparison payload ---


def test_complete_comparison_builds_platform_blocks_with_labels_and_provenance() -> (
    None
):
    body = _build()

    assert body["status"] == "complete"
    assert body["comparison_basis"]["provenance"] == "derived"
    assert body["unmeasured"] == [
        "contribution_margin",
        "incremental_orders",
        "retention_d30",
    ]
    assert body["disclaimer"] == domain.DISCLAIMER

    ifood, platform_a, platform_b = body["platforms"]
    assert ifood["platform"] == "ifood"
    assert ifood["claim_status"] == "synthetic_recorded"
    assert ifood["delivery_payment_total"] == {"amount": "91.84", "currency": "BRL"}
    assert ifood["per_hour"] == {
        "amount": "27.55",
        "currency": "BRL",
        "provenance": "derived",
    }
    assert ifood["coverage"]["delivery_count"] == 10
    assert ifood["coverage"]["observation_count"] == 0
    assert ifood["coverage"]["period_start"] == "2026-11-01T10:00:00"
    assert ifood["source"]["dataset"] == "courier-activity/deliveries.csv"
    assert len(ifood["source"]["record_ids"]) == 10

    assert platform_a["label"] == "Plataforma A (fictícia)"
    assert platform_a["claim_status"] == "synthetic_reported"
    assert platform_a["delivery_payment_total"] == {"amount": "7.81", "currency": "BRL"}
    assert platform_a["per_hour"]["amount"] == "23.43"
    assert platform_a["coverage"]["period_start"] is None
    assert platform_a["coverage"]["delivery_count"] is None
    assert platform_a["coverage"]["observation_count"] == 1
    assert platform_b["per_hour"]["amount"] == "25.44"


def test_money_amounts_always_have_two_decimal_places() -> None:
    body = _build(
        observations=[
            _observation("fictional_platform_a", "7.8"),
            _observation("fictional_platform_b", "8.50"),
        ]
    )
    for block in body["platforms"]:
        assert len(block["delivery_payment_total"]["amount"].split(".")[1]) == 2


# --- completeness rules: incomplete fixtures are rejected, never imputed ---


def test_missing_session_in_slot_is_rejected() -> None:
    missing = _missing(sessions=[_session(time_slot="night")])
    assert (None, "Sem sessão para o turno day.") in missing


def test_two_sessions_in_slot_are_ambiguous() -> None:
    missing = _missing(sessions=[_session(), _session(session_id="SES999")])
    assert (None, "Mais de uma sessão para o turno day.") in missing


def test_zero_working_time_session_is_rejected() -> None:
    missing = _missing(sessions=[_session(working_time_min=0)])
    assert (None, "Sessão sem tempo trabalhado válido no turno day.") in missing


def test_session_without_working_time_is_rejected() -> None:
    missing = _missing(sessions=[_session(working_time_min=None)])
    assert any(platform is None for platform, _ in missing)


def test_missing_platform_observation_is_reported_by_platform() -> None:
    missing = _missing(observations=[_observation("fictional_platform_a", "7.81")])
    assert missing == [("fictional_platform_b", REASON_NO_OBSERVATION)]


def test_observation_with_zero_working_time_does_not_count() -> None:
    missing = _missing(
        observations=[
            _observation("fictional_platform_a", "7.81"),
            _observation("fictional_platform_b", "8.48", working_time_min=0),
        ]
    )
    assert missing == [("fictional_platform_b", REASON_NO_OBSERVATION)]


def test_observation_with_null_payment_rejects_the_platform() -> None:
    missing = _missing(
        observations=[
            _observation("fictional_platform_a", None),
            _observation("fictional_platform_b", "8.48"),
        ]
    )
    assert missing == [("fictional_platform_a", "Observação sem valor de pagamento.")]


def test_unexpected_claim_status_is_rejected() -> None:
    missing = _missing(
        observations=[
            _observation(
                "fictional_platform_a", "7.81", claim_status="synthetic_recorded"
            ),
            _observation("fictional_platform_b", "8.48"),
        ]
    )
    assert missing == [("fictional_platform_a", "Status de declaração inesperado.")]


def test_delivery_with_null_payment_rejects_ifood() -> None:
    deliveries = _deliveries()
    deliveries[0] = DeliveryRecord("DEL001", "COU001", "SES001", None, "synthetic")
    missing = _missing(deliveries=deliveries)
    assert missing == [("ifood", "Entrega sem valor de pagamento registrado.")]


def test_no_deliveries_in_session_rejects_ifood() -> None:
    missing = _missing(deliveries=[])
    assert missing == [("ifood", "Sem entrega com pagamento para o turno day.")]


def test_mixed_provenance_in_deliveries_rejects_ifood() -> None:
    deliveries = _deliveries()
    deliveries[1] = DeliveryRecord(
        "DEL002", "COU001", "SES001", Decimal("9.56"), "reported"
    )
    missing = _missing(deliveries=deliveries)
    assert missing == [("ifood", "Proveniência inconsistente nas entregas.")]


def test_every_incomplete_platform_is_listed_in_one_error() -> None:
    missing = _missing(
        sessions=[],
        observations=[],
    )
    platforms = [platform for platform, _ in missing]
    assert platforms == [None, "ifood", "fictional_platform_a", "fictional_platform_b"]


# --- HTTP seam ---


@pytest.fixture
def s05_client(client: TestClient) -> TestClient:
    response = client.post("/api/scenario", json={"scenario_id": "S05"})
    assert response.status_code == 200
    return client


def test_comparison_is_disabled_in_s01(client: TestClient) -> None:
    response = client.get("/api/couriers/COU001/earnings/comparison?time_slot=day")
    assert response.status_code == 404
    assert response.json() == {"detail": "Recurso indisponível no cenário S01."}


def test_comparison_matches_dataset_values_for_cou001_in_s05(
    s05_client: TestClient,
) -> None:
    response = s05_client.get("/api/couriers/COU001/earnings/comparison?time_slot=day")
    assert response.status_code == 200
    body = response.json()
    assert body["scenario_id"] == "S05"
    assert body["dataset_version"] == "1.0.0"
    assert body["status"] == "complete"
    by_platform = {block["platform"]: block for block in body["platforms"]}
    assert by_platform["ifood"]["delivery_payment_total"]["amount"] == "91.84"
    assert by_platform["ifood"]["per_hour"]["amount"] == "27.55"
    assert by_platform["ifood"]["coverage"]["delivery_count"] == 10
    assert (
        by_platform["fictional_platform_a"]["delivery_payment_total"]["amount"]
        == "7.81"
    )
    assert (
        by_platform["fictional_platform_b"]["delivery_payment_total"]["amount"]
        == "8.48"
    )
    assert by_platform["fictional_platform_b"]["per_hour"]["amount"] == "25.44"


def test_unknown_courier_returns_404(s05_client: TestClient) -> None:
    response = s05_client.get("/api/couriers/COU999/earnings/comparison")
    assert response.status_code == 404
    assert response.json() == {"detail": "Entregador não encontrado."}


def test_incomplete_fixture_returns_422_with_missing_items(
    s05_client: TestClient, db_path: Path
) -> None:
    connection = db.connect(db_path)
    try:
        connection.execute(
            "DELETE FROM platform_observations WHERE observation_id = 'OBS0012'"
        )
        connection.commit()
    finally:
        connection.close()

    response = s05_client.get("/api/couriers/COU001/earnings/comparison?time_slot=day")
    assert response.status_code == 422
    assert response.json() == {
        "detail": {
            "message": "Dados insuficientes para comparar ganhos neste turno.",
            "missing": [
                {"platform": "fictional_platform_b", "reason": REASON_NO_OBSERVATION}
            ],
        }
    }


def test_slot_without_session_returns_422(s05_client: TestClient) -> None:
    response = s05_client.get(
        "/api/couriers/COU001/earnings/comparison?time_slot=night"
    )
    assert response.status_code == 422
    detail = response.json()["detail"]
    assert detail["missing"][0] == {
        "platform": None,
        "reason": "Sem sessão para o turno night.",
    }
