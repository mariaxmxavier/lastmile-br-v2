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


def output_json_schema() -> dict[str, object]:
    """JSON schema sent to Ollama ``format`` so output matches ``FIELD_SPECS``.

    Returns:
        A JSON schema: four required fields, each ``{value, evidence}``.
    """
    entries: dict[str, object] = {}
    for spec in FIELD_SPECS:
        entries[spec.name] = {
            "type": "object",
            "properties": {
                "value": {"type": [spec.value_type, "null"]},
                "evidence": {"type": ["string", "null"]},
            },
            "required": ["value", "evidence"],
            "additionalProperties": False,
        }
    return {
        "type": "object",
        "properties": entries,
        "required": [spec.name for spec in FIELD_SPECS],
        "additionalProperties": False,
    }

