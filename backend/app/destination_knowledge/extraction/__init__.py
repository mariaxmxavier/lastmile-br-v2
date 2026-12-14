"""Assisted report extraction: local model, research fixtures, manual fallback, grounded drafts."""

from __future__ import annotations

from .config import DEFAULT_CONFIG, ExtractionConfig
from .errors import (
    EmptyReportError,
    ExtractionError,
    InvalidModelOutputError,
    InvalidModeError,
    ModelUnavailableError,
)
from .fixtures import FixtureCase, FixtureStore
from .ollama import OllamaAdapter
from .service import ExtractionService

__all__ = [
    "DEFAULT_CONFIG",
    "EmptyReportError",
    "ExtractionConfig",
    "ExtractionError",
    "ExtractionService",
    "FixtureCase",
    "FixtureStore",
    "InvalidModeError",
    "InvalidModelOutputError",
    "ModelUnavailableError",
    "OllamaAdapter",
]
