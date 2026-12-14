"""Redaction of personal data and access codes before any shared output.

Stored text is kept as submitted. Redaction runs only on output that other
couriers can see (guidance and published review values). Raw text stays
available to the submitter and reviewer through the report detail endpoint.

Order matters: access codes are removed first so that an 8-digit code after
"código" is not later read as a phone number.
"""

from __future__ import annotations

import re
from collections import Counter
from collections.abc import Mapping
from typing import Any

PERSONAL_DATA = "personal_data"
ACCESS_CODE = "access_code"

PERSONAL_PLACEHOLDER = "[dado pessoal removido]"
ACCESS_CODE_PLACEHOLDER = "[código de acesso removido]"

# Keyword, then up to three non-numeric words, then a token that starts with a digit.
_ACCESS_CODE_KEYWORD_RE = re.compile(
    r"(?i)\b(?:c[óo]digo|senha|cadeado)"
    r"(?:\s+(?!\d)[^\s,.;:]+){0,5}?"
    r"\s*[:\-]?\s*[#*]?(?=[\w#*-]*\d)[\w#*-]+(?:\s\d\b)*"
)
_HASH_CODE_RE = re.compile(r"#\s?\d+|\b\d+\s?#")

_ADDRESS_RE = re.compile(
    r"(?i)\b(?:rua|r\.|avenida|av\.|travessa|alameda|estrada|rodovia|praça)\s+"
    r"[^\n,;]{2,60}?"
    r"(?:,\s*|\s+(?:n[º°o.]?\s*)?)\d+[a-z]?\b"
)

_EMAIL_RE = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")
_CPF_RE = re.compile(r"\b\d{3}[.\s]\d{3}[.\s]\d{3}[-.\s]?\d{2}\b|\b\d{11}\b")
_PHONE_RE = re.compile(
    r"(?<!\d)(?:\+?55[\s-]?)?(?:\(?\d{2}\)?[\s-]?)?(?:9[\s-]?)?\d{4}[\s-]?\d{4}(?!\d)"
)
_PLATE_RE = re.compile(r"(?i)\b[A-Z]{3}-?\d[A-Z0-9]\d{2}\b")
_NAME_RE = re.compile(
    r"(?i)(\bmeu nome [ée]|\bsou (?:o|a)|\bme chamo|\bchamo-me)\s+([^\W\d_]+(?:\s+[^\W\d_]+){0,2})"
)


def _replace(
    pattern: re.Pattern[str],
    text: str,
    kind: str,
    counts: Counter[str],
    replacement: Any,
) -> str:
    def _sub(match: re.Match[str]) -> str:
        counts[kind] += 1
        if callable(replacement):
            return replacement(match)
        return replacement

    return pattern.sub(_sub, text)


def redact_text(text: str, counts: Counter[str] | None = None) -> str:
    """Return ``text`` with access codes, addresses and personal data replaced.

    ``counts`` (if given) is incremented per replacement, keyed by ``PERSONAL_DATA``
    or ``ACCESS_CODE``.
    """
    if counts is None:
        counts = Counter()
    result = _replace(
        _ACCESS_CODE_KEYWORD_RE, text, ACCESS_CODE, counts, ACCESS_CODE_PLACEHOLDER
    )
    result = _replace(
        _HASH_CODE_RE, result, ACCESS_CODE, counts, ACCESS_CODE_PLACEHOLDER
    )
    result = _replace(_ADDRESS_RE, result, PERSONAL_DATA, counts, PERSONAL_PLACEHOLDER)
    result = _replace(_EMAIL_RE, result, PERSONAL_DATA, counts, PERSONAL_PLACEHOLDER)
    result = _replace(_CPF_RE, result, PERSONAL_DATA, counts, PERSONAL_PLACEHOLDER)
    result = _replace(_PHONE_RE, result, PERSONAL_DATA, counts, PERSONAL_PLACEHOLDER)
    result = _replace(_PLATE_RE, result, PERSONAL_DATA, counts, PERSONAL_PLACEHOLDER)
    result = _replace(
        _NAME_RE,
        result,
        PERSONAL_DATA,
        counts,
        lambda m: f"{m.group(1)} {PERSONAL_PLACEHOLDER}",
    )
    return result


def redact_fields(fields: Mapping[str, Any], counts: Counter[str]) -> dict[str, Any]:
    """Redact every string value of a field mapping; other values pass through."""
    return {
        key: redact_text(value, counts) if isinstance(value, str) else value
        for key, value in fields.items()
    }


def redaction_summary(counts: Counter[str]) -> list[dict[str, Any]]:
    """Return the ``redactions`` array: one entry per kind that replaced something."""
    return [
        {"kind": kind, "count": counts[kind]}
        for kind in (PERSONAL_DATA, ACCESS_CODE)
        if counts[kind] > 0
    ]
