"""Fixture mode: look up a report's research case in the vendored courier-reports dataset.

The dataset has no extracted field values, only case types and claims. A
fixture match therefore yields a draft whose fields are all unknown, labelled
with the research case type. Nothing is inferred from the claim text.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

REPORTS_FILE = "courier-reports/reports.jsonl"
FACTS_FILE = "courier-reports/facts.jsonl"


@dataclass(frozen=True)
class FixtureCase:
    """A research report matched to its fact rows.

    Attributes:
        report_id: Research report ID, such as ``REP001``.
        episode_id: Research episode ID, such as ``DEL001``.
        fact_ids: Fact IDs linked to the report.
        case_types: Case types of the linked facts, in fact order.
    """

    report_id: str
    episode_id: str
    fact_ids: tuple[str, ...]
    case_types: tuple[str, ...]


class FixtureStore:
    """Read-only index of research reports and facts, keyed by normalized text."""

    def __init__(self, dataset_dir: Path) -> None:
        """Create the store. Files are read on first lookup.

        Args:
            dataset_dir: Root of the vendored dataset (``data/dataset``).
        """
        self._dataset_dir = dataset_dir
        self._by_text: dict[str, FixtureCase] | None = None

    def find(self, report_text: str) -> FixtureCase | None:
        """Return the research case whose report text equals ``report_text``.

        Args:
            report_text: Submitted report text.

        Returns:
            The matching case, or ``None`` when no research report has this text.
        """
        if self._by_text is None:
            self._by_text = self._load()
        return self._by_text.get(_normalize(report_text))

    def _load(self) -> dict[str, FixtureCase]:
        facts = {
            row["fact_id"]: row for row in _read_jsonl(self._dataset_dir / FACTS_FILE)
        }
        index: dict[str, FixtureCase] = {}
        for row in _read_jsonl(self._dataset_dir / REPORTS_FILE):
            key = _normalize(row["text"])
            if not key or key in index:
                continue
            linked = [facts[fact_id] for fact_id in row["fact_ids"] if fact_id in facts]
            index[key] = FixtureCase(
                report_id=row["report_id"],
                episode_id=row["episode_id"],
                fact_ids=tuple(row["fact_ids"]),
                case_types=tuple(fact["case_type"] for fact in linked),
            )
        return index


def _normalize(text: str) -> str:
    return text.strip()


def _read_jsonl(path: Path) -> list[dict[str, object]]:
    rows: list[dict[str, object]] = []
    with path.open(encoding="utf-8") as handle:
        for line in handle:
            if line.strip():
                rows.append(json.loads(line))
    return rows
