"""Simulated rewards and tiers: pure rules, service totals, and the public HTTP seam."""

from __future__ import annotations

import csv
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import db
from app.rewards import service
from app.rewards.rules import (
    amounts_from_rule,
    cents_to_amount,
    tier_for_courier_index,
)
from app.shared.money import parse_brl, to_cents

DISABLED_DETAIL = "Recurso indisponível no cenário S01."
UNKNOWN_COURIER_DETAIL = "Entregador não encontrado."
EXPECTED_TIER_CENTS = {"silver": 50, "gold": 100, "platinum": 150}


def _read_rewards_csv(dataset_dir: Path) -> list[dict[str, str]]:
    with (dataset_dir / "courier-activity" / "rewards.csv").open(
        encoding="utf-8"
    ) as handle:
        return list(csv.DictReader(handle))


def _set_scenario(client: TestClient, scenario_id: str) -> None:
    response = client.post("/api/scenario", json={"scenario_id": scenario_id})
    assert response.status_code == 200


# --- pure rules -------------------------------------------------------------


def test_tier_cycles_by_courier_index() -> None:
    assert [tier_for_courier_index(i) for i in range(1, 7)] == [
        "silver",
        "gold",
        "platinum",
        "silver",
        "gold",
        "platinum",
    ]


def test_tier_index_below_one_is_rejected() -> None:
    with pytest.raises(ValueError):
        tier_for_courier_index(0)


def test_amounts_are_parsed_to_cents_from_rule() -> None:
    rule = {"amount_brl": {"silver": "0.50", "gold": "1.00", "platinum": "1.50"}}
    assert amounts_from_rule(rule) == EXPECTED_TIER_CENTS


def test_missing_tier_amount_is_rejected() -> None:
    with pytest.raises(ValueError):
        amounts_from_rule({"amount_brl": {"silver": "0.50", "gold": "1.00"}})


def test_amount_with_sub_cent_precision_is_rejected() -> None:
    with pytest.raises(ValueError):
        amounts_from_rule(
            {"amount_brl": {"silver": "0.505", "gold": "1.00", "platinum": "1.50"}}
        )


def test_cents_format_as_two_place_string_without_float() -> None:
    assert cents_to_amount(50) == "0.50"
    assert cents_to_amount(0) == "0.00"
    assert cents_to_amount(9184) == "91.84"
    with pytest.raises(ValueError):
        cents_to_amount(-1)


# --- scenario gating --------------------------------------------------------


def test_simulated_rewards_is_404_in_s01(client: TestClient) -> None:
    response = client.get("/api/couriers/COU001/simulated-rewards")
    assert response.status_code == 404
    assert response.json() == {"detail": DISABLED_DETAIL}


def test_reward_tiers_is_404_in_s01(client: TestClient) -> None:
    response = client.get("/api/reward-tiers")
    assert response.status_code == 404
    assert response.json() == {"detail": DISABLED_DETAIL}


# --- S05 courier detail -----------------------------------------------------


def test_courier_detail_for_cou001_matches_contract_example(client: TestClient) -> None:
    _set_scenario(client, "S05")
    body = client.get("/api/couriers/COU001/simulated-rewards").json()

    assert body["scenario_id"] == "S05"
    assert body["courier_id"] == "COU001"
    assert body["rule"] == {
        "rule_version": "experimental-v1",
        "label": "Regra experimental de recompensa simulada",
        "eligibility": "Todas as entregas sintéticas são elegíveis neste exercício funcional.",
        "payment_authorization": False,
        "provenance": "synthetic",
    }
    assert body["tier"] == {
        "tier": "silver",
        "label": "Silver",
        "amount_per_delivery": {"amount": "0.50", "currency": "BRL"},
        "assignment": "Atribuição cíclica por índice do entregador.",
        "provenance": "synthetic",
    }
    assert body["conventional_delivery_payment"]["total"] == {
        "amount": "91.84",
        "currency": "BRL",
    }
    assert body["conventional_delivery_payment"]["delivery_count"] == 10
    assert body["conventional_delivery_payment"]["is_simulated"] is False
    assert body["simulated_reward"]["total"] == {"amount": "5.00", "currency": "BRL"}
    assert body["simulated_reward"]["eligible_delivery_count"] == 10
    assert body["simulated_reward"]["is_simulated"] is True
    assert body["simulated_reward"]["status"] == "simulated"
    assert body["totals"]["conventional_payment"] == {
        "amount": "91.84",
        "currency": "BRL",
    }
    assert body["totals"]["simulated_reward"] == {
        "amount": "5.00",
        "currency": "BRL",
        "is_simulated": True,
    }


def test_each_delivery_row_traces_rule_tier_and_amount(client: TestClient) -> None:
    _set_scenario(client, "S05")
    body = client.get("/api/couriers/COU001/simulated-rewards").json()

    first = body["deliveries"][0]
    assert first["delivery_id"] == "DEL001"
    assert first["destination_id"] == "DST001"
    assert first["completed_at"] == "2026-11-01T10:15:00"
    assert first["conventional_payment"] == {"amount": "8.47", "currency": "BRL"}
    reward = first["simulated_reward"]
    assert reward["eligible"] is True
    assert reward["tier"] == "silver"
    assert reward["amount"] == {"amount": "0.50", "currency": "BRL"}
    assert reward["rule_version"] == "experimental-v1"
    assert reward["provenance"] == "synthetic"
    assert reward["is_simulated"] is True
    assert reward["source"] == {
        "dataset": "courier-activity/rewards.csv",
        "record_id": "DEL001",
    }
    assert len(body["deliveries"]) == 10


def test_conventional_and_simulated_are_never_summed(client: TestClient) -> None:
    _set_scenario(client, "S05")
    body = client.get("/api/couriers/COU001/simulated-rewards").json()
    # Totals stay separate objects; no combined figure appears at the top level.
    assert set(body["totals"]) == {"conventional_payment", "simulated_reward"}
    assert "total" not in body
    assert body["totals"]["simulated_reward"]["is_simulated"] is True


def test_every_courier_tier_matches_cyclic_index_and_csv(
    client: TestClient, dataset_dir: Path
) -> None:
    _set_scenario(client, "S05")
    csv_rows = _read_rewards_csv(dataset_dir)
    csv_by_delivery = {row["delivery_id"]: row for row in csv_rows}

    for index in range(1, 21):
        courier_id = f"COU{index:03d}"
        body = client.get(f"/api/couriers/{courier_id}/simulated-rewards").json()
        expected_tier = tier_for_courier_index(index)
        assert body["tier"]["tier"] == expected_tier, courier_id
        assert len(body["deliveries"]) == 10
        for delivery in body["deliveries"]:
            row = csv_by_delivery[delivery["delivery_id"]]
            reward = delivery["simulated_reward"]
            assert reward["tier"] == row["reward_tier"] == expected_tier
            assert reward["amount"]["amount"] == row["reward_per_delivery"]
            assert reward["eligible"] is (row["eligible"] == "true")

    total_eligible = sum(
        client.get(f"/api/couriers/COU{i:03d}/simulated-rewards").json()[
            "simulated_reward"
        ]["eligible_delivery_count"]
        for i in range(1, 21)
    )
    assert total_eligible == len(csv_rows) == 200


def test_unknown_courier_is_404(client: TestClient) -> None:
    _set_scenario(client, "S05")
    response = client.get("/api/couriers/COU999/simulated-rewards")
    assert response.status_code == 404
    assert response.json() == {"detail": UNKNOWN_COURIER_DETAIL}


# --- tiers endpoint ---------------------------------------------------------


def test_reward_tiers_lists_three_seeded_tiers(client: TestClient) -> None:
    _set_scenario(client, "S05")
    body = client.get("/api/reward-tiers").json()

    assert body["rule_version"] == "experimental-v1"
    tiers = {item["tier"]: item for item in body["tiers"]}
    assert list(tiers) == ["silver", "gold", "platinum"]
    assert tiers["silver"]["amount_per_delivery"] == {
        "amount": "0.50",
        "currency": "BRL",
    }
    assert tiers["gold"]["amount_per_delivery"] == {"amount": "1.00", "currency": "BRL"}
    assert tiers["platinum"]["amount_per_delivery"] == {
        "amount": "1.50",
        "currency": "BRL",
    }
    for item in body["tiers"]:
        assert item["criteria"]["performance_threshold"] is None
        assert item["provenance"] == "synthetic"
        assert (
            item["source"]
            == "data/dataset/scenarios/S05.json#experimental_reward_rules"
        )
        assert "1 → Silver, 2 → Gold, 3 → Platinum" in item["criteria"]["assignment"]


# --- cost total for the demo report ----------------------------------------


def test_cost_total_matches_rewards_csv_sum(db_path: Path, dataset_dir: Path) -> None:
    connection = db.connect(db_path)
    try:
        cost = service.simulated_reward_cost_total(connection, dataset_dir)
    finally:
        connection.close()

    csv_rows = _read_rewards_csv(dataset_dir)
    expected_cents = sum(
        to_cents(parse_brl(r["reward_per_delivery"]))
        for r in csv_rows
        if r["eligible"] == "true"
    )
    assert cost["total"] == {
        "amount": cents_to_amount(expected_cents),
        "currency": "BRL",
    }
    assert cost["total"]["amount"] == "195.00"
    assert cost["eligible_delivery_count"] == 200
    assert cost["courier_count"] == 20
    assert cost["is_simulated"] is True
    assert cost["payment_authorization"] is False
    assert cost["provenance"] == "synthetic"

    by_tier = {item["tier"]: item for item in cost["by_tier"]}
    assert by_tier["silver"]["eligible_delivery_count"] == 70
    assert by_tier["silver"]["total"] == {"amount": "35.00", "currency": "BRL"}
    assert by_tier["gold"]["eligible_delivery_count"] == 70
    assert by_tier["gold"]["total"] == {"amount": "70.00", "currency": "BRL"}
    assert by_tier["platinum"]["eligible_delivery_count"] == 60
    assert by_tier["platinum"]["total"] == {"amount": "90.00", "currency": "BRL"}


def test_cost_total_rejects_rewards_that_disagree_with_rule(
    db_path: Path, dataset_dir: Path
) -> None:
    connection = db.connect(db_path)
    try:
        connection.execute(
            "UPDATE rewards SET reward_per_delivery_cents = 99 WHERE delivery_id = 'DEL001'"
        )
        connection.commit()
        with pytest.raises(ValueError):
            service.simulated_reward_cost_total(connection, dataset_dir)
    finally:
        connection.close()


def test_courier_detail_rejects_rewards_that_disagree_with_rule(
    db_path: Path, dataset_dir: Path
) -> None:
    connection = db.connect(db_path)
    try:
        connection.execute(
            "UPDATE rewards SET reward_per_delivery_cents = 99 WHERE delivery_id = 'DEL001'"
        )
        connection.commit()
        with pytest.raises(ValueError):
            service.courier_simulated_rewards(connection, "COU001", "S05", dataset_dir)
    finally:
        connection.close()
