"""Exceptions raised by the report extraction pipeline."""

from __future__ import annotations


class ExtractionError(Exception):
    """Base class for extraction failures."""


class EmptyReportError(ExtractionError):
    """The report text is empty after trimming; the router maps this to 422."""


class InvalidModeError(ExtractionError):
    """The requested ``preferred_mode`` is not ``live`` or ``fixture``."""


class ModelUnavailableError(ExtractionError):
    """The local model could not be reached or returned an HTTP error.

    Attributes:
        reason: ``timeout`` or ``connection_error``.
    """

    def __init__(self, message: str, reason: str = "connection_error") -> None:
        super().__init__(message)
        self.reason = reason


class InvalidModelOutputError(ExtractionError):
    """The model answered, but the answer is not the expected JSON shape or types.

    Attributes:
        reason: ``invalid_json`` or ``schema_error``.
    """

    def __init__(self, message: str, reason: str = "schema_error") -> None:
        super().__init__(message)
        self.reason = reason

