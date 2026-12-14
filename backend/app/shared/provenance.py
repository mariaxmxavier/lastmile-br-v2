"""Provenance labels attached to every stored record and every API value.

The label says where a value came from, so that synthetic fixtures, courier
claims, verified records and derived values are never confused.
"""

from __future__ import annotations

from enum import StrEnum


class Provenance(StrEnum):
    """Origin label for a value.

    - ``SYNTHETIC``: invented test data from the research dataset.
    - ``REPORTED``: a claim made by a person or a source; not independently verified.
    - ``VERIFIED``: confirmed against a primary record.
    - ``DERIVED``: computed by the application from other labelled values.
    - ``REAL_AGGREGATE``: published aggregate data from an external source.
    """

    SYNTHETIC = "synthetic"
    REPORTED = "reported"
    VERIFIED = "verified"
    DERIVED = "derived"
    REAL_AGGREGATE = "real_aggregate"


def parse_provenance(raw: str) -> Provenance:
    """Parse a provenance label from the dataset or a request.

    Raises:
        ValueError: if the label is not one of the known ``Provenance`` values.
    """
    try:
        return Provenance(raw.strip())
    except ValueError as exc:
        raise ValueError(f"Proveniencia desconhecida: {raw!r}") from exc
