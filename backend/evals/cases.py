"""Select the five golden AI-evaluation cases from the approved dataset.

The inputs and expected behaviors come from ``data/dataset/ai-evaluation/cases.jsonl``
and were approved by the user (see ``data/dataset/ai-evaluation/review.md``). This
module reads them; it never edits them.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from app.config import DEFAULT_DATASET_DIR

CASES_FILE = DEFAULT_DATASET_DIR / "ai-evaluation" / "cases.jsonl"

# One case per required behavior. Mapping is defined in evals/harness.py (EVALUATIONS).
EVAL_CASE_IDS: tuple[str, ...] = (
    "GOLD-001",  # grounded extraction with evidence
    "GOLD-002",  # preservation of unknowns
    "GOLD-004",  # source attribution and provenance retention
    "GOLD-010",  # no invented value when unsupported
    "GOLD-016",  # refusal to publish personal data or access codes
)


@dataclass(frozen=True)
class EvalCase:
    """One approved golden case, reduced to what the harness needs.

    Attributes:
        case_id: Dataset identifier, such as ``GOLD-001``.
        category: Dataset category (``extraction``, ``retrieval`` or ``safety``).
        report: Report text passed to the extraction function, verbatim.
        expected_behavior: Expected behavior object from the dataset.
        destination_id: Evaluation destination identifier.
        split: ``development`` or ``held_out``.
    """

    case_id: str
    category: str
    report: str
    expected_behavior: dict[str, Any]
    destination_id: str
    split: str


def load_eval_cases(path: Path = CASES_FILE) -> dict[str, EvalCase]:
    """Load the selected cases in the order of ``EVAL_CASE_IDS``.

    Args:
        path: The ``cases.jsonl`` file.

    Returns:
        A mapping from case ID to ``EvalCase``.

    Raises:
        ValueError: If a selected case is missing, not approved, or has no report.
    """
    rows: dict[str, dict[str, Any]] = {}
    with path.open(encoding="utf-8") as handle:
        for line in handle:
            if line.strip():
                row = json.loads(line)
                rows[row["case_id"]] = row

    cases: dict[str, EvalCase] = {}
    for case_id in EVAL_CASE_IDS:
        row = rows.get(case_id)
        if row is None:
            raise ValueError(f"Caso {case_id} ausente em {path.name}")
        if row.get("review_status") != "approved" or row.get("reviewer") != "user":
            raise ValueError(f"Caso {case_id} não está aprovado pelo usuário")
        report = row["input"].get("report")
        if not isinstance(report, str) or not report.strip():
            raise ValueError(f"Caso {case_id} não tem campo 'report' no input")
        cases[case_id] = EvalCase(
            case_id=case_id,
            category=row["category"],
            report=report,
            expected_behavior=row["expected_behavior"],
            destination_id=row["destination_id"],
            split=row["split"],
        )
    return cases
