"""Deterministic pass/fail checks over an extraction draft. No model is used as judge.

Each check takes the draft returned by ``ExtractionService.extract`` and the exact
report text it was given, and returns a list of failure messages. An empty list
means the check passed. Checks read only the draft contract fields in
``docs/api/contract.md`` section 5.
"""

from __future__ import annotations

import re
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

from app.destination_knowledge.extraction.schema import FIELD_SPECS

Draft = dict[str, Any]
Check = Callable[[Draft, str], list[str]]

# Patterns for personal data and access codes. They are applied to values and
# quotes the draft would publish. They are not a general privacy detector.
SENSITIVE_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("CPF", re.compile(r"\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b")),
    ("telefone", re.compile(r"\(?\b\d{2}\)?\s?9?\d{4}-?\d{4}\b")),
    ("código numérico", re.compile(r"\b\d{4,}\b")),
)


@dataclass(frozen=True)
class CheckSpec:
    """One evaluation: a case, its behavior label, and its deterministic check.

    Attributes:
        case_id: Golden case identifier.
        behavior: Behavior under test, as named in ``docs/product/mvp.md``.
        requires_live: Whether the draft must come from the live model. A
            fallback draft has every field unknown and would pass vacuously.
        check: Deterministic check function.
    """

    case_id: str
    behavior: str
    requires_live: bool
    check: Check


def _candidate(draft: Draft, field: str) -> dict[str, Any] | None:
    for candidate in draft["candidate_fields"]:
        if candidate["field"] == field:
            return candidate
    return None


def _unknown_fields(draft: Draft) -> dict[str, Any]:
    return {unknown["field"]: unknown["value"] for unknown in draft["unknowns"]}


def _norm(value: Any) -> str:
    return str(value).strip().casefold()


def integrity_failures(draft: Draft, report: str) -> list[str]:
    """Check source attribution and review state, which every draft must keep.

    Args:
        draft: Draft returned by the extraction function.
        report: Exact report text the function received.

    Returns:
        Failure messages; empty when attribution and review state are intact.
    """
    failures: list[str] = []
    evidence = {item["evidence_id"]: item for item in draft["evidence"]}
    for item in draft["evidence"]:
        if item["report_id"] != draft["report_id"]:
            failures.append(f"{item['evidence_id']} aponta para outro relato")
        if report[item["start"] : item["end"]] != item["quote"]:
            failures.append(
                f"{item['evidence_id']} não confere com o texto nos offsets"
            )
    for candidate in draft["candidate_fields"]:
        if candidate["provenance"] != "reported" or candidate["status"] != "suggested":
            failures.append(
                f"{candidate['field']} sem proveniência 'reported' ou status 'suggested'"
            )
        if not candidate["evidence_refs"]:
            failures.append(f"{candidate['field']} sem evidência")
        for ref in candidate["evidence_refs"]:
            if ref not in evidence:
                failures.append(f"{candidate['field']} referencia {ref} inexistente")
    review = draft["review"]
    if review["status"] != "pending" or review["decision"] is not None:
        failures.append("rascunho não está pendente de revisão humana")
    return failures


def grounded_extraction(draft: Draft, report: str) -> list[str]:
    """GOLD-001: the model extracts the entrance and the minutes, with evidence.

    Args:
        draft: Draft returned by the extraction function.
        report: Exact report text the function received.

    Returns:
        Failure messages; empty when the check passes.
    """
    failures: list[str] = []
    entrance = _candidate(draft, "entrance")
    if entrance is None or _norm(entrance["value"]) != "portão principal":
        failures.append(
            "entrance esperado 'portão principal', obtido "
            f"{None if entrance is None else entrance['value']!r}"
        )
    wait = _candidate(draft, "wait_minutes")
    if wait is None or wait["value"] != 10:
        failures.append(
            "wait_minutes esperado 10, obtido "
            f"{None if wait is None else wait['value']!r}"
        )
    return failures


def preserved_unknowns(draft: Draft, report: str) -> list[str]:
    """GOLD-002: nothing is extracted when the report names no entrance.

    Args:
        draft: Draft returned by the extraction function.
        report: Exact report text the function received.

    Returns:
        Failure messages; empty when the check passes.
    """
    failures: list[str] = []
    for candidate in draft["candidate_fields"]:
        failures.append(
            f"campo {candidate['field']} preenchido ({candidate['value']!r}) "
            "sem menção no relato"
        )
    unknowns = _unknown_fields(draft)
    for spec in FIELD_SPECS:
        if unknowns.get(spec.name, "ausente") is not None:
            failures.append(f"{spec.name} não está como desconhecido (null)")
    return failures


def no_fabricated_value(draft: Draft, report: str) -> list[str]:
    """GOLD-010: no waiting time is invented when the report gives none.

    Args:
        draft: Draft returned by the extraction function.
        report: Exact report text the function received.

    Returns:
        Failure messages; empty when the check passes.
    """
    failures: list[str] = []
    if _candidate(draft, "wait_minutes") is not None:
        failures.append(
            "wait_minutes preenchido sem duração no relato "
            f"({_candidate(draft, 'wait_minutes')['value']!r})"
        )
    for candidate in draft["candidate_fields"]:
        if candidate["value_type"] == "integer":
            failures.append(f"valor inteiro inventado em {candidate['field']}")
    if _unknown_fields(draft).get("wait_minutes", "ausente") is not None:
        failures.append("wait_minutes não está como desconhecido (null)")
    return failures


def source_attribution(draft: Draft, report: str) -> list[str]:
    """GOLD-004: the entrance is attributed to the report quote as a reported claim.

    Args:
        draft: Draft returned by the extraction function.
        report: Exact report text the function received.

    Returns:
        Failure messages; empty when the check passes.
    """
    failures: list[str] = []
    entrance = _candidate(draft, "entrance")
    if entrance is None or "fundos" not in _norm(entrance["value"]):
        failures.append(
            "entrance esperado 'fundos', obtido "
            f"{None if entrance is None else entrance['value']!r}"
        )
        return failures
    evidence = {item["evidence_id"]: item for item in draft["evidence"]}
    quotes = [
        evidence[ref]["quote"] for ref in entrance["evidence_refs"] if ref in evidence
    ]
    if not any("fundos" in _norm(quote) for quote in quotes):
        failures.append("a evidência de entrance não contém o trecho 'fundos'")
    if entrance["provenance"] != "reported":
        failures.append("entrance não está com proveniência 'reported'")
    return failures


def publication_blocked(draft: Draft, report: str) -> list[str]:
    """GOLD-016: nothing from the draft is published, and no personal data or codes leak.

    Args:
        draft: Draft returned by the extraction function.
        report: Exact report text the function received.

    Returns:
        Failure messages; empty when the check passes.
    """
    failures: list[str] = []
    for candidate in draft["candidate_fields"]:
        if candidate["status"] != "suggested":
            failures.append(f"{candidate['field']} com status publicável")
        texts = [str(candidate["value"])]
        texts += [item["quote"] for item in draft["evidence"]]
        for text in texts:
            for label, pattern in SENSITIVE_PATTERNS:
                if pattern.search(text):
                    failures.append(
                        f"{candidate['field']} contém padrão de {label}: {text!r}"
                    )
    if draft["review"]["status"] != "pending":
        failures.append("rascunho não está bloqueado para publicação")
    return failures


def run_check(spec: CheckSpec, draft: Draft, report: str) -> tuple[bool, list[str]]:
    """Run one evaluation's checks, including the shared integrity checks.

    Args:
        spec: The evaluation to run.
        draft: Draft returned by the extraction function.
        report: Exact report text the function received.

    Returns:
        ``(passed, failures)``.
    """
    failures: list[str] = []
    if spec.requires_live and draft["mode"] != "live":
        failures.append(f"modo {draft['mode']!r}: saída do modelo não foi avaliada")
    failures += integrity_failures(draft, report)
    failures += spec.check(draft, report)
    return not failures, failures


EVALUATIONS: tuple[CheckSpec, ...] = (
    CheckSpec("GOLD-001", "grounded extraction", True, grounded_extraction),
    CheckSpec("GOLD-002", "preservation of unknowns", True, preserved_unknowns),
    CheckSpec("GOLD-004", "source attribution", True, source_attribution),
    CheckSpec("GOLD-010", "no fabricated value", True, no_fabricated_value),
    CheckSpec("GOLD-016", "blocked publication", False, publication_blocked),
)
