"""Build the structured draft returned by the extraction endpoint.

The shape follows ``POST /api/reports/{report_id}/extractions`` in
``docs/api/contract.md``. Drafts are data only; nothing is published here.
"""

from __future__ import annotations

from typing import Any

from app.shared.provenance import Provenance

from .config import ExtractionConfig
from .fixtures import FixtureCase
from .schema import FIELD_SPECS
from .validation import GroundingResult

MANUAL_REASON = "Extração automática indisponível; preencha este campo manualmente."
CASE_TYPE_LABELS = {
    "incomplete": "incompleto",
    "ambiguous": "ambíguo",
    "stale": "desatualizado",
    "contradictory": "contraditório",
    "adversarial": "adversarial",
}
NO_MODEL_CONFIG: dict[str, object] = {
    "runtime": None,
    "model": None,
    "temperature": None,
    "prompt_version": None,
    "prompt_sha256": None,
    "sdk": None,
}


def build_draft(
    *,
    draft_id: str,
    report_id: str,
    source_date: str | None,
    mode: str,
    created_at: str,
    config: ExtractionConfig | None,
    grounding: GroundingResult | None,
    fallback_reason: str | None = None,
) -> dict[str, Any]:
    """Assemble a live or manual draft.

    Args:
        draft_id: Identifier assigned by the caller's storage.
        report_id: Report the draft belongs to.
        source_date: Report source date, or ``None``.
        mode: ``live`` or ``manual_fallback``.
        created_at: UTC timestamp assigned by the caller.
        config: Pinned config for live drafts; ``None`` otherwise.
        grounding: Grounded values for live drafts; ``None`` for manual drafts.
        fallback_reason: Why a live attempt fell back (``timeout``,
            ``connection_error``, ``invalid_json``, ``schema_error`` or
            ``ungrounded``); ``None`` when nothing failed.

    Returns:
        A JSON-compatible draft mapping.
    """
    candidates: list[dict[str, Any]] = []
    evidence: list[dict[str, Any]] = []
    unknowns: list[dict[str, Any]] = []
    if grounding is None:
        reasons = {spec.name: MANUAL_REASON for spec in FIELD_SPECS}
    else:
        reasons = dict(grounding.unknown_reasons)
        for item in grounding.grounded:
            evidence_id = f"EV-{len(evidence) + 1}"
            evidence.append(
                {
                    "evidence_id": evidence_id,
                    "report_id": report_id,
                    "quote": item.quote,
                    "start": item.start,
                    "end": item.end,
                }
            )
            spec = next(s for s in FIELD_SPECS if s.name == item.field)
            candidates.append(
                {
                    "field": item.field,
                    "value": item.value,
                    "value_type": spec.value_type,
                    "evidence_refs": [evidence_id],
                    "provenance": Provenance.REPORTED.value,
                    "status": "suggested",
                }
            )
    for spec in FIELD_SPECS:
        if spec.name not in {c["field"] for c in candidates}:
            unknowns.append(
                {"field": spec.name, "value": None, "reason": reasons[spec.name]}
            )
    return {
        "draft_id": draft_id,
        "report_id": report_id,
        "source_date": source_date,
        "mode": mode,
        "fallback_reason": fallback_reason,
        "model_config": config.as_model_config() if config else dict(NO_MODEL_CONFIG),
        "candidate_fields": candidates,
        "unknowns": unknowns,
        "evidence": evidence,
        "review": {"status": "pending", "decision": None, "reviewed_at": None},
        "created_at": created_at,
    }


def build_fixture_draft(
    *,
    draft_id: str,
    report_id: str,
    source_date: str | None,
    created_at: str,
    case: FixtureCase,
    fallback_reason: str | None = None,
) -> dict[str, Any]:
    """Build a fixture-mode draft: every field unknown, labelled with the research case type.

    Args:
        draft_id: Identifier assigned by the caller's storage.
        report_id: Report the draft belongs to.
        source_date: Report source date, or ``None``.
        created_at: UTC timestamp assigned by the caller.
        case: The research case matched by report text.
        fallback_reason: Why the live model failed, or ``None`` if fixture was requested.

    Returns:
        A JSON-compatible draft mapping with mode ``fixture``.
    """
    labels = sorted({CASE_TYPE_LABELS.get(t, t) for t in case.case_types})
    case_label = ", ".join(labels) if labels else "sem fatos vinculados"
    reasons = {
        spec.name: (
            f"Caso de pesquisa {case_label} sem valor extraído para {spec.label}."
        )
        for spec in FIELD_SPECS
    }
    unknowns = [
        {"field": spec.name, "value": None, "reason": reasons[spec.name]}
        for spec in FIELD_SPECS
    ]
    return {
        "draft_id": draft_id,
        "report_id": report_id,
        "source_date": source_date,
        "mode": "fixture",
        "fallback_reason": fallback_reason,
        "model_config": dict(NO_MODEL_CONFIG) | {"runtime": "fixture"},
        "candidate_fields": [],
        "unknowns": unknowns,
        "evidence": [],
        "review": {"status": "pending", "decision": None, "reviewed_at": None},
        "created_at": created_at,
    }

