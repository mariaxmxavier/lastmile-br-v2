"""Extraction workflow: live model, then fixture, then manual fallback.

Every fallback from a live attempt records ``fallback_reason`` in the draft and
is logged at WARNING level. ``preferred_mode="manual"`` skips model and fixtures.
When ``preferred_mode`` is ``None`` the ``LASTMILE_EXTRACTION_MODE`` env decides.

Order for ``preferred_mode="live"``: the local model; if it is unreachable or
its output is invalid, a matching research fixture; otherwise a manual draft
with every field unknown. ``preferred_mode="fixture"`` skips the model.

The service is framework-free. The caller supplies ``draft_id`` and
``created_at`` so that storage and clock stay outside this package.
"""

from __future__ import annotations

import logging
from typing import Any

from .config import DEFAULT_CONFIG, ExtractionConfig, default_extraction_mode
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

PREFERRED_MODES = ("live", "fixture", "manual")
logger = logging.getLogger(__name__)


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
        preferred_mode: str | None = None,
    ) -> dict[str, Any]:
        """Build a draft for one report.

        Args:
            draft_id: Identifier assigned by the caller's storage.
            report_id: Report being extracted.
            text: Report text. Treated as data; offsets refer to this exact string.
            source_date: Report source date, or ``None``.
            created_at: UTC timestamp assigned by the caller.
            preferred_mode: ``live``, ``fixture`` or ``manual``; ``None`` reads
                ``LASTMILE_EXTRACTION_MODE`` (default ``live``).

        Returns:
            A JSON-compatible draft. ``mode`` is ``live``, ``fixture`` or
            ``manual_fallback``.

        Raises:
            EmptyReportError: If ``text`` is blank.
            InvalidModeError: If ``preferred_mode`` is not supported.
        """
        if preferred_mode is None:
            preferred_mode = default_extraction_mode()
        if not text.strip():
            raise EmptyReportError("O relato está vazio.")
        if preferred_mode not in PREFERRED_MODES:
            raise InvalidModeError(f"Modo de extração desconhecido: {preferred_mode!r}")

        if preferred_mode == "live":
            try:
                answers = parse_model_output(self._adapter.generate(text))
            except (ModelUnavailableError, InvalidModelOutputError) as error:
                logger.warning(
                    "Extração live falhou (%s): %s", error.reason, error, exc_info=False
                )
                return self._fallback(
                    draft_id, report_id, text, source_date, created_at, error.reason
                )
            grounding = ground_answers(answers, text)
            proposed = any(a.value is not None for a in answers.values())
            if proposed and not grounding.grounded:
                logger.warning(
                    "Extração live sem nenhum valor ancorado no relato %s", report_id
                )
                return self._fallback(
                    draft_id, report_id, text, source_date, created_at, "ungrounded"
                )
            return build_draft(
                draft_id=draft_id,
                report_id=report_id,
                source_date=source_date,
                mode="live",
                created_at=created_at,
                config=self._config,
                grounding=grounding,
            )
        if preferred_mode == "manual":
            return self._fallback(
                draft_id, report_id, text, source_date, created_at, None, fixtures=False
            )
        return self._fallback(draft_id, report_id, text, source_date, created_at, None)
    def _fallback(
        self,
        draft_id: str,
        report_id: str,
        text: str,
        source_date: str | None,
        created_at: str,
        reason: str | None,
        *,
        fixtures: bool = True,
    ) -> dict[str, Any]:
        case = self._fixtures.find(text) if fixtures else None
        if case is not None:
            return build_fixture_draft(
                draft_id=draft_id,
                report_id=report_id,
                source_date=source_date,
                created_at=created_at,
                case=case,
                fallback_reason=reason,
            )
        return build_draft(
            draft_id=draft_id,
            report_id=report_id,
            source_date=source_date,
            mode="manual_fallback",
            created_at=created_at,
            config=None,
            grounding=None,
            fallback_reason=reason,
        )

