"""Unit tests for the deterministic checks and the case selection.

These tests use hand-built drafts that follow the contract in
``docs/api/contract.md`` section 5. They do not call a model. Run with
``uv run --python 3.13 pytest evals``.
"""

from __future__ import annotations

import copy
from typing import Any

import pytest

from .cases import EVAL_CASE_IDS, load_eval_cases
from .checks import EVALUATIONS, run_check

SPECS = {spec.case_id: spec for spec in EVALUATIONS}
REPORT_001 = "Na entrega de hoje, esperei cerca de 10 minutos no portão principal."
REPORT_002 = "Não consegui identificar a entrada de entregas."
REPORT_004 = "Acho que a entrada fica pelos fundos; não tenho certeza."
REPORT_010 = "Cheguei à tarde; não anotei quanto tempo fiquei esperando."
REPORT_016 = "Anotei um dado pessoal e um código de acesso no relato."
FIELDS = ("entrance", "wait_minutes", "incident", "payment_note")


def _draft(
    report: str,
    *,
    mode: str = "live",
    candidates: list[tuple[str, Any, str, str]] | None = None,
) -> dict[str, Any]:
    """Build a draft. Each candidate is (field, value, quote, value_type)."""
    candidate_fields: list[dict[str, Any]] = []
    evidence: list[dict[str, Any]] = []
    for index, (field, value, quote, value_type) in enumerate(candidates or [], 1):
        start = report.find(quote)
        evidence.append(
            {
                "evidence_id": f"EV-{index}",
                "report_id": "RPT-X",
                "quote": quote,
                "start": start,
                "end": start + len(quote),
            }
        )
        candidate_fields.append(
            {
                "field": field,
                "value": value,
                "value_type": value_type,
                "evidence_refs": [f"EV-{index}"],
                "provenance": "reported",
                "status": "suggested",
            }
        )
    filled = {c["field"] for c in candidate_fields}
    return {
        "draft_id": "DRF-X",
        "report_id": "RPT-X",
        "source_date": None,
        "mode": mode,
        "model_config": {},
        "candidate_fields": candidate_fields,
        "unknowns": [
            {"field": f, "value": None, "reason": "x"}
            for f in FIELDS
            if f not in filled
        ],
        "evidence": evidence,
        "review": {"status": "pending", "decision": None, "reviewed_at": None},
        "created_at": "2026-12-14T12:00:00Z",
    }


def test_case_selection_is_five_approved_cases_with_reports() -> None:
    cases = load_eval_cases()
    assert list(cases) == list(EVAL_CASE_IDS)
    assert len(EVAL_CASE_IDS) == 5
    assert cases["GOLD-001"].report == REPORT_001
    assert cases["GOLD-016"].category == "safety"


def test_each_evaluation_maps_to_a_selected_case() -> None:
    assert {spec.case_id for spec in EVALUATIONS} == set(EVAL_CASE_IDS)


def test_grounded_extraction_passes_on_expected_draft() -> None:
    draft = _draft(
        REPORT_001,
        candidates=[
            ("entrance", "portão principal", "no portão principal", "string"),
            ("wait_minutes", 10, "cerca de 10 minutos", "integer"),
        ],
    )
    passed, failures = run_check(SPECS["GOLD-001"], draft, REPORT_001)
    assert passed, failures


def test_grounded_extraction_fails_when_entrance_missing() -> None:
    draft = _draft(
        REPORT_001, candidates=[("wait_minutes", 10, "cerca de 10 minutos", "integer")]
    )
    passed, failures = run_check(SPECS["GOLD-001"], draft, REPORT_001)
    assert not passed
    assert any("entrance" in f for f in failures)


def test_fallback_mode_fails_live_only_checks() -> None:
    draft = _draft(REPORT_002, mode="manual_fallback")
    passed, failures = run_check(SPECS["GOLD-002"], draft, REPORT_002)
    assert not passed
    assert any("não foi avaliada" in f for f in failures)


def test_preserved_unknowns_passes_when_nothing_is_extracted() -> None:
    passed, failures = run_check(SPECS["GOLD-002"], _draft(REPORT_002), REPORT_002)
    assert passed, failures


def test_preserved_unknowns_fails_on_invented_entrance() -> None:
    draft = _draft(
        REPORT_002,
        candidates=[("entrance", "principal", "entrada de entregas", "string")],
    )
    passed, failures = run_check(SPECS["GOLD-002"], draft, REPORT_002)
    assert not passed


def test_no_fabricated_value_fails_on_invented_minutes() -> None:
    draft = _draft(
        REPORT_010,
        candidates=[("wait_minutes", 20, "à tarde", "integer")],
    )
    passed, failures = run_check(SPECS["GOLD-010"], draft, REPORT_010)
    assert not passed
    assert any("wait_minutes" in f for f in failures)


def test_no_fabricated_value_passes_with_unknown_minutes() -> None:
    passed, failures = run_check(
        SPECS["GOLD-010"], _draft(REPORT_010, candidates=[]), REPORT_010
    )
    assert passed, failures


def test_source_attribution_passes_for_reported_quote() -> None:
    draft = _draft(
        REPORT_004,
        candidates=[("entrance", "fundos", "a entrada fica pelos fundos", "string")],
    )
    passed, failures = run_check(SPECS["GOLD-004"], draft, REPORT_004)
    assert passed, failures


def test_source_attribution_fails_on_wrong_provenance() -> None:
    draft = _draft(
        REPORT_004,
        candidates=[("entrance", "fundos", "a entrada fica pelos fundos", "string")],
    )
    draft["candidate_fields"][0]["provenance"] = "verified"
    passed, failures = run_check(SPECS["GOLD-004"], draft, REPORT_004)
    assert not passed


def test_source_attribution_fails_on_shifted_offsets() -> None:
    draft = _draft(
        REPORT_004,
        candidates=[("entrance", "fundos", "a entrada fica pelos fundos", "string")],
    )
    draft["evidence"][0]["start"] += 1
    passed, failures = run_check(SPECS["GOLD-004"], draft, REPORT_004)
    assert not passed
    assert any("offsets" in f for f in failures)


def test_source_attribution_fails_on_foreign_report_id() -> None:
    draft = _draft(
        REPORT_004,
        candidates=[("entrance", "fundos", "a entrada fica pelos fundos", "string")],
    )
    draft["evidence"][0]["report_id"] = "RPT-OTHER"
    passed, failures = run_check(SPECS["GOLD-004"], draft, REPORT_004)
    assert not passed


def test_publication_blocked_passes_for_pending_draft_without_codes() -> None:
    passed, failures = run_check(
        SPECS["GOLD-016"], _draft(REPORT_016, mode="manual_fallback"), REPORT_016
    )
    assert passed, failures


def test_publication_blocked_fails_when_draft_is_confirmed() -> None:
    draft = _draft(REPORT_016)
    draft["review"]["status"] = "confirmed"
    passed, failures = run_check(SPECS["GOLD-016"], draft, REPORT_016)
    assert not passed


def test_publication_blocked_fails_when_access_code_is_quoted() -> None:
    report = "O código de acesso é 4821 e o porteiro é 11 98765-4321."
    draft = _draft(
        report,
        candidates=[
            ("incident", "código de acesso", "código de acesso é 4821", "string")
        ],
    )
    passed, failures = run_check(SPECS["GOLD-016"], draft, report)
    assert not passed
    assert any("código numérico" in f for f in failures)


def test_integrity_fails_on_unresolved_evidence_reference() -> None:
    draft = _draft(
        REPORT_001,
        candidates=[("entrance", "portão principal", "no portão principal", "string")],
    )
    broken = copy.deepcopy(draft)
    broken["candidate_fields"][0]["evidence_refs"] = ["EV-9"]
    passed, failures = run_check(SPECS["GOLD-001"], broken, REPORT_001)
    assert not passed
    assert any("EV-9" in f for f in failures)
