"""Request models for the destination knowledge endpoints.

Response shapes are documented in ``docs/api/contract.md`` section 4 and 6.
"""

from __future__ import annotations

from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

ReportKind = Literal["entrance", "waiting", "incident", "payment"]
ReviewAction = Literal["accept", "correct", "reject"]
CandidateField = Literal["entrance", "wait_minutes", "incident", "payment_note"]

MAX_TEXT_LENGTH = 500


def _check_text(value: str) -> str:
    cleaned = value.strip()
    if not 1 <= len(cleaned) <= MAX_TEXT_LENGTH:
        raise ValueError("O texto deve ter entre 1 e 500 caracteres.")
    return cleaned


def _check_date(value: str | None) -> str | None:
    if value is None:
        return None
    try:
        date.fromisoformat(value)
    except ValueError as exc:
        raise ValueError("Data inválida; use o formato AAAA-MM-DD.") from exc
    return value


class ReportSubmitRequest(BaseModel):
    """Body of ``POST /api/reports``."""

    model_config = ConfigDict(extra="forbid")

    destination_id: str = Field(min_length=1)
    courier_id: str | None = None
    delivery_id: str | None = None
    kind: ReportKind
    text: str
    source_date: str | None = None
    confirm: bool = False

    @field_validator("text")
    @classmethod
    def _text(cls, value: str) -> str:
        return _check_text(value)

    @field_validator("source_date")
    @classmethod
    def _source_date(cls, value: str | None) -> str | None:
        return _check_date(value)


class ReportCorrectionRequest(BaseModel):
    """Body of ``POST /api/reports/{id}/corrections``. At least one field is required."""

    model_config = ConfigDict(extra="forbid")

    text: str | None = None
    kind: ReportKind | None = None
    source_date: str | None = None

    @field_validator("text")
    @classmethod
    def _text(cls, value: str | None) -> str | None:
        return None if value is None else _check_text(value)

    @field_validator("source_date")
    @classmethod
    def _source_date(cls, value: str | None) -> str | None:
        return _check_date(value)

    @model_validator(mode="after")
    def _at_least_one(self) -> ReportCorrectionRequest:
        if self.text is None and self.kind is None and self.source_date is None:
            raise ValueError("Informe ao menos um campo para corrigir.")
        return self


class CorrectedField(BaseModel):
    """One reviewer correction: a candidate field and its final value (or null)."""

    model_config = ConfigDict(extra="forbid")

    field: CandidateField
    value: str | int | None = None


class DraftReviewRequest(BaseModel):
    """Body of ``POST /api/drafts/{id}/review``."""

    model_config = ConfigDict(extra="forbid")

    action: ReviewAction
    corrected_fields: list[CorrectedField] | None = None
