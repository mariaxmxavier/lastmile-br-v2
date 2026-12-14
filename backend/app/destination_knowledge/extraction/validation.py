"""Parse model output and ground every proposed value in the report text.

A value is kept only when its quote is an exact substring of the report and the
value itself appears in that quote. Anything else becomes an unknown. Output
with the wrong shape or types is rejected as a whole.
"""

from __future__ import annotations

import json
import re
import unicodedata
from dataclasses import dataclass
from typing import Any

from .errors import InvalidModelOutputError
from .schema import FIELD_SPECS, MAX_WAIT_MINUTES, FieldSpec

ANSWER_KEYS = frozenset({"value", "evidence"})

_UNITS = {
    "zero": 0, "um": 1, "uma": 1, "dois": 2, "duas": 2, "tres": 3, "quatro": 4,
    "cinco": 5, "seis": 6, "sete": 7, "oito": 8, "nove": 9, "dez": 10, "onze": 11,
    "doze": 12, "treze": 13, "catorze": 14, "quatorze": 14, "quinze": 15,
    "dezesseis": 16, "dezessete": 17, "dezoito": 18, "dezenove": 19,
}
_TENS = {
    "vinte": 20, "trinta": 30, "quarenta": 40, "cinquenta": 50, "sessenta": 60,
    "setenta": 70, "oitenta": 80, "noventa": 90,
}
_HUNDREDS = {"cem": 100, "cento": 100, "duzentos": 200, "trezentos": 300}
_ALL_WORDS = {**_UNITS, **_TENS, **_HUNDREDS}


def _fold(text: str) -> str:
    decomposed = unicodedata.normalize("NFKD", text.casefold())
    return "".join(ch for ch in decomposed if not unicodedata.combining(ch))


def _numbers_in(quote: str) -> set[int]:
    """Integers written in ``quote`` as digits or Portuguese number words.

    Handles runs such as ``vinte e cinco`` (25) and ``meia hora`` (30).

    Args:
        quote: Evidence quote.

    Returns:
        Every integer the quote states, including each word of a compound.
    """
    found = {int(m) for m in re.findall(r"(?<!\d)\d+(?!\d)", quote)}
    words = re.findall(r"[a-z]+", _fold(quote))
    if "meia" in words and "hora" in words:
        found.add(30)
    index = 0
    while index < len(words):
        if words[index] not in _ALL_WORDS:
            index += 1
            continue
        total = _ALL_WORDS[words[index]]
        found.add(total)
        index += 1
        while (
            index + 1 < len(words)
            and words[index] == "e"
            and words[index + 1] in _ALL_WORDS
        ):
            total += _ALL_WORDS[words[index + 1]]
            found.add(total)
            index += 2
    return found


@dataclass(frozen=True)
class FieldAnswer:
    """One field as proposed by the model, before grounding.

    Attributes:
        value: Proposed value, already type-checked (``str``, ``int`` or ``None``).
        evidence: Proposed verbatim quote, or ``None``.
    """

    value: str | int | None
    evidence: str | None


def parse_model_output(raw: str) -> dict[str, FieldAnswer]:
    """Parse and type-check the model's JSON object.

    Args:
        raw: Raw model message content.

    Returns:
        A mapping from every candidate field name to its ``FieldAnswer``.

    Raises:
        InvalidModelOutputError: If the text is not JSON, the keys differ from the
            candidate fields, or any value or evidence has the wrong type.
    """
    try:
        payload = json.loads(raw)
    except (json.JSONDecodeError, TypeError) as error:
        raise InvalidModelOutputError(
            "Saída do modelo não é JSON", reason="invalid_json"
        ) from error
    if not isinstance(payload, dict):
        raise InvalidModelOutputError(
            "Saída do modelo não é um objeto", reason="invalid_json"
        )
    expected = {spec.name for spec in FIELD_SPECS}
    if set(payload) != expected:
        raise InvalidModelOutputError(
            "Chaves da saída do modelo não correspondem aos campos"
        )

    answers: dict[str, FieldAnswer] = {}
    for spec in FIELD_SPECS:
        answers[spec.name] = _parse_answer(spec, payload[spec.name])
    return answers


def _parse_answer(spec: FieldSpec, entry: Any) -> FieldAnswer:
    if not isinstance(entry, dict) or set(entry) != ANSWER_KEYS:
        raise InvalidModelOutputError(f"Campo {spec.name} sem value/evidence")
    value = entry["value"]
    evidence = entry["evidence"]
    if value is not None:
        if spec.value_type == "string":
            if not isinstance(value, str):
                raise InvalidModelOutputError(f"Campo {spec.name} deve ser texto")
        elif isinstance(value, bool) or not isinstance(value, int):
            raise InvalidModelOutputError(f"Campo {spec.name} deve ser inteiro")
    if evidence is not None and not isinstance(evidence, str):
        raise InvalidModelOutputError(f"Evidência de {spec.name} deve ser texto")
    return FieldAnswer(value=value, evidence=evidence)


@dataclass(frozen=True)
class GroundedValue:
    """A value that passed grounding.

    Attributes:
        field: Candidate field name.
        value: The grounded value.
        quote: The report substring that supports it.
        start: Start offset of ``quote`` in the report text.
        end: End offset (exclusive) of ``quote`` in the report text.
    """

    field: str
    value: str | int
    quote: str
    start: int
    end: int


@dataclass(frozen=True)
class GroundingResult:
    """Grounded values and the reasons other fields stayed unknown."""

    grounded: tuple[GroundedValue, ...]
    unknown_reasons: dict[str, str]


def ground_answers(
    answers: dict[str, FieldAnswer], report_text: str
) -> GroundingResult:
    """Keep only values that the report text supports.

    Args:
        answers: Parsed model answers keyed by field name.
        report_text: The report text the model saw.

    Returns:
        Grounded values, plus a pt-BR reason for every field that is unknown.
    """
    grounded: list[GroundedValue] = []
    reasons: dict[str, str] = {}
    for spec in FIELD_SPECS:
        answer = answers[spec.name]
        if answer.value is None:
            reasons[spec.name] = f"O relato não menciona {spec.label}."
            continue
        found = _ground_one(spec, answer, report_text)
        if found is None:
            reasons[spec.name] = (
                f"Sem evidência literal no relato para {spec.label}; "
                "campo mantido como desconhecido."
            )
        else:
            grounded.append(found)
    return GroundingResult(grounded=tuple(grounded), unknown_reasons=reasons)


def _ground_one(
    spec: FieldSpec, answer: FieldAnswer, report_text: str
) -> GroundedValue | None:
    quote = answer.evidence
    value = answer.value
    if not quote or value is None:
        return None
    start = report_text.find(quote)
    if start < 0:
        return None
    if spec.value_type == "string":
        if not isinstance(value, str) or not value.strip():
            return None
        if value.strip().casefold() not in quote.casefold():
            return None
        return GroundedValue(spec.name, value.strip(), quote, start, start + len(quote))
    if not isinstance(value, int) or not 0 <= value <= MAX_WAIT_MINUTES:
        return None
    if value not in _numbers_in(quote):
        return None
    return GroundedValue(spec.name, value, quote, start, start + len(quote))

