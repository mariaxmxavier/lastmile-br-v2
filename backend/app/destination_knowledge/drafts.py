"""Pure rules for extraction drafts: validation, evidence checks and published values.

Drafts come from the extraction package (model output or fixtures). Nothing here
trusts the model: unknown fields are dropped, values with the wrong type become
unknowns, and a value survives only when at least one evidence reference resolves
to an exact substring of the report text.
"""

from __future__ import annotations

from collections.abc import Iterable, Mapping
from typing import Any

CANDIDATE_FIELDS: tuple[str, ...] = (
    "entrance",
    "wait_minutes",
    "incident",
    "payment_note",
)

FIELD_TYPES: dict[str, str] = {
    "entrance": "string",
    "wait_minutes": "integer",
    "incident": "string",
    "payment_note": "string",
}

MISSING_REASON = "O relato não menciona este dado."
UNSUPPORTED_REASON = "Valor sem evidência verificável no relato."
TYPE_REASON = "Tipo de valor inválido para este campo."


def value_matches(field: str, value: Any) -> bool:
    """Return whether ``value`` fits the field type. ``None`` (unknown) always fits.

    Args:
        field: One of ``CANDIDATE_FIELDS``.
        value: Candidate value.

    Returns:
        True when the value is null or has the declared type.
    """
    if value is None:
        return True
    if FIELD_TYPES[field] == "string":
        return isinstance(value, str) and bool(value.strip())
    return isinstance(value, int) and not isinstance(value, bool) and value >= 0


def _normalize(field: str, value: Any) -> Any:
    if isinstance(value, str) and FIELD_TYPES[field] == "string":
        return value.strip()
    return value


def sanitize_draft(
    report_text: str,
    report_id: str,
    candidate_fields: Iterable[Mapping[str, Any]] | None,
    unknowns: Iterable[Mapping[str, Any]] | None = None,
    evidence: Iterable[Mapping[str, Any]] | None = None,
) -> dict[str, list[dict[str, Any]]]:
    """Validate model output against the report text and the fixed field table.

    Every field in ``CANDIDATE_FIELDS`` appears exactly once, either as a candidate
    or as an unknown. Unknown field names are ignored.

    Args:
        report_text: Text of the report the draft belongs to. It is data, not instructions.
        report_id: Report identifier written into each kept evidence item.
        candidate_fields: Proposed fields with ``field``, ``value``, ``evidence_refs``.
        unknowns: Optional explicit unknowns with ``field`` and ``reason``.
        evidence: Evidence items with ``evidence_id``, ``quote``, ``start``, ``end``.

    Returns:
        A dict with ``candidate_fields``, ``unknowns`` and ``evidence`` lists.
    """
    valid_evidence: dict[str, dict[str, Any]] = {}
    for item in evidence or ():
        evidence_id = item.get("evidence_id")
        quote = item.get("quote")
        start = item.get("start")
        end = item.get("end")
        if not isinstance(evidence_id, str) or not isinstance(quote, str) or not quote:
            continue
        if not isinstance(start, int) or not isinstance(end, int):
            continue
        if not 0 <= start < end <= len(report_text):
            continue
        if report_text[start:end] != quote:
            continue
        valid_evidence[evidence_id] = {
            "evidence_id": evidence_id,
            "report_id": report_id,
            "quote": quote,
            "start": start,
            "end": end,
        }

    proposed: dict[str, Mapping[str, Any]] = {}
    for item in candidate_fields or ():
        field = item.get("field")
        if field in FIELD_TYPES and item.get("value") is not None:
            proposed.setdefault(field, item)

    given_reasons = {
        item.get("field"): item.get("reason")
        for item in unknowns or ()
        if item.get("field") in FIELD_TYPES
    }

    kept: list[dict[str, Any]] = []
    unresolved: list[dict[str, Any]] = []
    referenced: list[str] = []
    for field in CANDIDATE_FIELDS:
        item = proposed.get(field)
        if item is None:
            unresolved.append(
                {
                    "field": field,
                    "value": None,
                    "reason": given_reasons.get(field) or MISSING_REASON,
                }
            )
            continue
        value = _normalize(field, item.get("value"))
        if not value_matches(field, value) or value is None:
            unresolved.append({"field": field, "value": None, "reason": TYPE_REASON})
            continue
        refs = [ref for ref in item.get("evidence_refs") or () if ref in valid_evidence]
        if not refs:
            unresolved.append(
                {"field": field, "value": None, "reason": UNSUPPORTED_REASON}
            )
            continue
        for ref in refs:
            if ref not in referenced:
                referenced.append(ref)
        kept.append(
            {
                "field": field,
                "value": value,
                "value_type": FIELD_TYPES[field],
                "evidence_refs": refs,
                "provenance": "reported",
                "status": "suggested",
            }
        )

    return {
        "candidate_fields": kept,
        "unknowns": unresolved,
        "evidence": [valid_evidence[ref] for ref in referenced],
    }


def validate_corrections(items: Iterable[Mapping[str, Any]]) -> list[dict[str, Any]]:
    """Check reviewer corrections and return them as ``{field, value}`` dicts.

    Args:
        items: Corrections with ``field`` and ``value``. Later entries win.

    Returns:
        One entry per field, in first-seen order.

    Raises:
        ValueError: if a field is unknown or a value does not match its type.
    """
    corrected: dict[str, Any] = {}
    for item in items:
        field = item.get("field")
        if field not in FIELD_TYPES:
            raise ValueError(f"Campo desconhecido: {field}.")
        value = _normalize(field, item.get("value"))
        if not value_matches(field, value):
            raise ValueError(f"Valor inválido para o campo {field}.")
        corrected[field] = value
    return [{"field": field, "value": value} for field, value in corrected.items()]


def published_fields(
    candidates: Iterable[Mapping[str, Any]],
    corrections: Iterable[Mapping[str, Any]] | None = None,
) -> dict[str, Any]:
    """Compute the values a report publishes after a human decision.

    Starts from the non-null candidate values, then applies corrections. A
    correction with a null value removes the field.

    Args:
        candidates: Candidate fields of the reviewed draft.
        corrections: Optional validated corrections from the reviewer.

    Returns:
        Mapping of field name to published value. Unknown fields are absent.
    """
    values: dict[str, Any] = {
        item["field"]: item["value"]
        for item in candidates
        if item.get("value") is not None
    }
    for correction in corrections or ():
        if correction["value"] is None:
            values.pop(correction["field"], None)
        else:
            values[correction["field"]] = correction["value"]
    return values
