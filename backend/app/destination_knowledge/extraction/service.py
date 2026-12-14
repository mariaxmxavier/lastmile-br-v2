"""Extraction workflow: live model, then fixture, then manual fallback.

Order for ``preferred_mode="live"``: the local model; if it is unreachable or
its output is invalid, a matching research fixture; otherwise a manual draft
with every field unknown. ``preferred_mode="fixture"`` skips the model.

The service is framework-free. The caller supplies ``draft_id`` and
``created_at`` so that storage and clock stay outside this package.
"""

from __future__ import annotations

from typing import Any

from .config import DEFAULT_CONFIG, ExtractionConfig
from .drafts import build_draft, build_fixture_draft
from .errors import (
    EmptyReportError,
    InvalidModelOutputError,
    InvalidModeError,
    ModelUnavailableError,
)
from .fixtures import FixtureStore
from .ollama import OllamaAdapter
from .validation import ground_answers, parse_model_output

PREFERRED_MODES = ("live", "fixture")


class ExtractionService:
    """Produces one structured draft for one report."""

    def __init__(
        self,
        fixtures: FixtureStore,
        *,
        config: ExtractionConfig = DEFAULT_CONFIG,
        adapter: OllamaAdapter | None = None,
    ) -> None:
        """Create the service.

        Args:
            fixtures: Research fixture index used for fixture mode and fallback.
            config: Pinned model configuration, exposed in live drafts.
            adapter: Model adapter. Defaults to an ``OllamaAdapter`` built from
                ``config``. Tests inject one backed by ``httpx.MockTransport``.
        """
        self._config = config
        self._fixtures = fixtures
        self._adapter = adapter or OllamaAdapter(config)

    def extract(
        self,
        *,
        draft_id: str,
        report_id: str,
        text: str,
        source_date: str | None,
        created_at: str,
        preferred_mode: str = "live",
    ) -> dict[str, Any]:
        """Build a draft for one report.

        Args:
            draft_id: Identifier assigned by the caller's storage.
            report_id: Report being extracted.
            text: Report text. Treated as data; offsets refer to this exact string.
            source_date: Report source date, or ``None``.
            created_at: UTC timestamp assigned by the caller.
            preferred_mode: ``live`` (default) or ``fixture``.

        Returns:
            A JSON-compatible draft. ``mode`` is ``live``, ``fixture`` or
            ``manual_fallback``.

        Raises:
            EmptyReportError: If ``text`` is blank.
            InvalidModeError: If ``preferred_mode`` is not supported.
        """
        if not text.strip():
            raise EmptyReportError("O relato está vazio.")
        if preferred_mode not in PREFERRED_MODES:
            raise InvalidModeError(f"Modo de extração desconhecido: {preferred_mode!r}")

        if preferred_mode == "live":
            try:
                answers = parse_model_output(self._adapter.generate(text))
            except (ModelUnavailableError, InvalidModelOutputError):
                return self._fallback(
                    draft_id, report_id, text, source_date, created_at
                )
            return build_draft(
                draft_id=draft_id,
                report_id=report_id,
                source_date=source_date,
                mode="live",
                created_at=created_at,
                config=self._config,
                grounding=ground_answers(answers, text),
            )
        return self._fallback(draft_id, report_id, text, source_date, created_at)

    def _fallback(
        self,
        draft_id: str,
        report_id: str,
        text: str,
        source_date: str | None,
        created_at: str,
    ) -> dict[str, Any]:
        case = self._fixtures.find(text)
        if case is not None:
            return build_fixture_draft(
                draft_id=draft_id,
                report_id=report_id,
                source_date=source_date,
                created_at=created_at,
                case=case,
            )
        return build_draft(
            draft_id=draft_id,
            report_id=report_id,
            source_date=source_date,
            mode="manual_fallback",
            created_at=created_at,
            config=None,
            grounding=None,
        )
