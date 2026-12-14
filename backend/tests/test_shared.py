"""Deterministic checks for money arithmetic, provenance labels and feature flags."""

from __future__ import annotations

from decimal import Decimal
from pathlib import Path

import pytest

from app.shared.flags import FEATURE_KEYS, feature_enabled, feature_flags
from app.shared.money import format_brl, from_cents, parse_brl, sum_cents, to_cents
from app.shared.provenance import Provenance, parse_provenance


def test_parse_brl_keeps_two_places() -> None:
    assert parse_brl("8.47") == Decimal("8.47")
    assert parse_brl("0.50") == Decimal("0.50")
    assert parse_brl("1.5") == Decimal("1.50")


@pytest.mark.parametrize("text", ["8.475", "abc", "", "NaN", "Infinity"])
def test_parse_brl_rejects_invalid_values(text: str) -> None:
    with pytest.raises(ValueError):
        parse_brl(text)


def test_cents_round_trip_is_exact() -> None:
    assert to_cents(Decimal("8.47")) == 847
    assert from_cents(847) == Decimal("8.47")
    assert from_cents(50) == Decimal("0.50")
    assert to_cents(from_cents(1200)) == 1200


def test_to_cents_rejects_sub_cent_amounts() -> None:
    with pytest.raises(ValueError):
        to_cents(Decimal("0.005"))


def test_sum_cents_is_exact_integer_addition() -> None:
    # 0.1 + 0.2 is not exact in binary floats; integer cents stay exact.
    assert sum_cents([10, 20]) == 30
    assert from_cents(sum_cents([10, 20])) == Decimal("0.30")


@pytest.mark.parametrize(
    ("amount", "expected"),
    [
        (Decimal("8.47"), "R$ 8,47"),
        (Decimal("1234.5"), "R$ 1.234,50"),
        (Decimal("1234567.89"), "R$ 1.234.567,89"),
        (Decimal("0"), "R$ 0,00"),
    ],
)
def test_format_brl_uses_pt_br_separators(amount: Decimal, expected: str) -> None:
    assert format_brl(amount) == expected


def test_parse_provenance_accepts_known_labels() -> None:
    assert parse_provenance("synthetic") is Provenance.SYNTHETIC
    assert parse_provenance(" reported ") is Provenance.REPORTED


def test_parse_provenance_rejects_unknown_label() -> None:
    with pytest.raises(ValueError):
        parse_provenance("guessed")


def test_s01_has_every_feature_disabled(dataset_dir: Path) -> None:
    flags = feature_flags("S01", dataset_dir)
    assert set(flags) == set(FEATURE_KEYS)
    assert not any(flags.values())


def test_s05_has_the_five_package_features_enabled(dataset_dir: Path) -> None:
    flags = feature_flags("S05", dataset_dir)
    assert all(flags.values())
    assert len(flags) == 5


def test_feature_enabled_rejects_unknown_flag(dataset_dir: Path) -> None:
    with pytest.raises(KeyError):
        feature_enabled("S05", "payouts", dataset_dir)


def test_unknown_scenario_is_rejected(dataset_dir: Path) -> None:
    with pytest.raises(ValueError):
        feature_flags("S02", dataset_dir)
