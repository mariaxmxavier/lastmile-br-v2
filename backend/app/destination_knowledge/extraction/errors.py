"""Exceptions raised by the report extraction pipeline."""

from __future__ import annotations


class ExtractionError(Exception):
    """Base class for extraction failures."""


class EmptyReportError(ExtractionError):
    """The report text is empty after trimming; the router maps this to 422."""


class InvalidModeError(ExtractionError):
    """The requested ``preferred_mode`` is not ``live`` or ``fixture``."""


class ModelUnavailableError(ExtractionError):
    """The local model could not be reached or returned an HTTP error."""


class InvalidModelOutputError(ExtractionError):
    """The model answered, but the answer is not the expected JSON shape or types."""
