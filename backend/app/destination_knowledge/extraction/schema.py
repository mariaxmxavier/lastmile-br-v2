"""Fixed candidate fields and their types, as defined in docs/api/contract.md."""

from __future__ import annotations

from dataclasses import dataclass

MAX_WAIT_MINUTES = 1440


@dataclass(frozen=True)
class FieldSpec:
    """One candidate field the model may propose.

    Attributes:
        name: Field key in the contract.
        value_type: ``string`` or ``integer``.
        label: pt-BR description used in unknown reasons.
    """

    name: str
    value_type: str
    label: str


FIELD_SPECS: tuple[FieldSpec, ...] = (
    FieldSpec("entrance", "string", "a entrada"),
    FieldSpec("wait_minutes", "integer", "o tempo de espera"),
    FieldSpec("incident", "string", "o incidente"),
    FieldSpec("payment_note", "string", "a observação sobre pagamento"),
)
