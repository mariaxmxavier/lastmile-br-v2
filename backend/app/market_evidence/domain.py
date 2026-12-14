"""Pure rules for market evidence disclosure.

Market evidence is context, not a LastMile feature. A source's value may be
shown only when its license text positively names an open license. Everything
else (restricted, contractual, unknown, non-commercial, empty) is metadata only.
"""

from __future__ import annotations

import re

_OPEN = re.compile(r"\b(CC BY 4\.0|CC BY\b|CC0|MIT|Apache[ -]2\.0|ODbL|CDLA)", re.I)
_BLOCKING = re.compile(
    r"\bNC\b|NC-|\bND\b|n[aã]o |sem licen|contratual|privado|propriet|"
    r"pesquisa|verificar|pendente|restring|vedado",
    re.I,
)


def is_licensed_open(license_status: str | None) -> bool:
    """Return True only when the license text names an open license with no blocker."""
    if not license_status:
        return False
    return bool(_OPEN.search(license_status)) and not _BLOCKING.search(license_status)
