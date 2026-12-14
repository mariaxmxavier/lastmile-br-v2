"""Money helpers. Amounts are BRL and handled as ``Decimal`` at the edges.

Storage uses integer cents so sums are exact. Conversions go through
``Decimal`` quantized to two places; floats are never used.
"""

from __future__ import annotations

from decimal import ROUND_HALF_UP, Decimal, InvalidOperation
from collections.abc import Iterable

CENT = Decimal("0.01")
ZERO = Decimal("0.00")


def parse_brl(text: str) -> Decimal:
    """Parse a dataset decimal string such as ``"8.47"`` into a 2-place ``Decimal``.

    Raises:
        ValueError: if the text is not a finite decimal with at most two fractional digits.
    """
    try:
        value = Decimal(text.strip())
    except (InvalidOperation, AttributeError) as exc:
        raise ValueError(f"Valor monetário inválido: {text!r}") from exc
    if not value.is_finite():
        raise ValueError(f"Valor monetário inválido: {text!r}")
    if value != value.quantize(CENT):
        raise ValueError(f"Valor monetário com mais de duas casas decimais: {text!r}")
    return value.quantize(CENT)


def to_cents(amount: Decimal) -> int:
    """Convert a BRL ``Decimal`` to integer cents, rejecting sub-cent precision."""
    scaled = amount * 100
    if scaled != scaled.to_integral_value():
        raise ValueError(f"Valor com precisão abaixo de centavo: {amount}")
    return int(scaled)


def from_cents(cents: int) -> Decimal:
    """Convert integer cents to a 2-place BRL ``Decimal``."""
    return (Decimal(cents) / 100).quantize(CENT, rounding=ROUND_HALF_UP)


def sum_cents(values: Iterable[int]) -> int:
    """Sum integer cents exactly."""
    return sum(values)


def format_brl(amount: Decimal) -> str:
    """Format for pt-BR display, for example ``Decimal('8.47')`` -> ``"R$ 8,47"``."""
    quantized = amount.quantize(CENT, rounding=ROUND_HALF_UP)
    sign = "-" if quantized < 0 else ""
    integer_part, fraction = f"{abs(quantized):.2f}".split(".")
    groups: list[str] = []
    while len(integer_part) > 3:
        groups.insert(0, integer_part[-3:])
        integer_part = integer_part[:-3]
    groups.insert(0, integer_part)
    return f"{sign}R$ {'.'.join(groups)},{fraction}"
