"""Conflict detection between confirmed reports of one destination.

Conflicts are flagged and left open. They are never resolved automatically.
Comparison uses the raw published values, not the redacted output.
"""

from __future__ import annotations

from collections.abc import Iterable, Mapping
from typing import Any

CONFLICT_FIELD_SUMMARIES: dict[str, str] = {
    "entrance": "Relatos confirmados indicam entradas diferentes.",
    "wait_minutes": "Relatos confirmados indicam tempos de espera diferentes.",
}


def _comparable(value: Any) -> str:
    return str(value).strip().casefold()


def find_conflicts(
    destination_id: str, published: Iterable[Mapping[str, Any]]
) -> list[dict[str, Any]]:
    """Return one open conflict per report kind whose published values disagree.

    Args:
        destination_id: Destination the reports belong to.
        published: Confirmed reports as ``{report_id, kind, fields}`` mappings,
            where ``fields`` holds the raw published values.

    Returns:
        Conflict dicts with ``conflict_id``, ``kind``, ``report_ids``, ``summary``
        and ``status`` set to ``"open"``. Empty when nothing disagrees.
    """
    reports = list(published)
    conflicts: list[dict[str, Any]] = []
    for kind in sorted({report["kind"] for report in reports if report["kind"]}):
        members = [report for report in reports if report["kind"] == kind]
        summaries: list[str] = []
        involved: set[str] = set()
        for field, summary in CONFLICT_FIELD_SUMMARIES.items():
            present = [
                (report["report_id"], _comparable(report["fields"][field]))
                for report in members
                if report["fields"].get(field) is not None
            ]
            if len({value for _, value in present}) > 1:
                summaries.append(summary)
                involved.update(report_id for report_id, _ in present)
        if summaries:
            conflicts.append(
                {
                    "conflict_id": f"CFL-{destination_id}-{kind}",
                    "kind": kind,
                    "report_ids": sorted(involved),
                    "summary": " ".join(summaries),
                    "status": "open",
                }
            )
    return conflicts
