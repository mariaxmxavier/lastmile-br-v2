"""Ollama adapter: one structured-output chat call per report, temperature 0 and a seed."""

from __future__ import annotations

from typing import Any

import httpx

from .config import ExtractionConfig
from .errors import InvalidModelOutputError, ModelUnavailableError
from .prompt import build_messages
from .schema import output_json_schema


class OllamaAdapter:
    """Calls a local Ollama server and returns the raw model message text."""

    def __init__(
        self,
        config: ExtractionConfig,
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        """Create the adapter.

        Args:
            config: Pinned runtime settings.
            transport: Optional HTTP transport. Tests pass ``httpx.MockTransport``
                so no Ollama server is needed.
        """
        self._config = config
        self._client = httpx.Client(
            base_url=config.base_url,
            timeout=config.timeout_seconds,
            transport=transport,
        )

    @property
    def config(self) -> ExtractionConfig:
        """The pinned configuration this adapter uses.

        Returns:
            The ``ExtractionConfig`` passed at construction.
        """
        return self._config

    def close(self) -> None:
        """Release the underlying HTTP client."""
        self._client.close()

    def generate(self, report_text: str) -> str:
        """Ask the model for the candidate fields of one report.

        Args:
            report_text: Report text, treated as data.

        Returns:
            The model's raw message content, expected to be a JSON object.

        Raises:
            ModelUnavailableError: On connection failure, timeout, HTTP error,
                or a missing model.
            InvalidModelOutputError: If the response envelope has no message text.
        """
        payload: dict[str, Any] = {
            "model": self._config.model,
            "messages": build_messages(report_text),
            "stream": False,
            "format": output_json_schema(),
            "options": {
                "temperature": self._config.temperature,
                "seed": self._config.seed,
            },
        }
        try:
            response = self._client.post("/api/chat", json=payload)
        except httpx.TimeoutException as error:
            raise ModelUnavailableError(
                f"Tempo esgotado: {error}", reason="timeout"
            ) from error
        except httpx.HTTPError as error:
            raise ModelUnavailableError(str(error), reason="connection_error") from error
        if response.status_code != 200:
            raise ModelUnavailableError(
                f"Ollama respondeu HTTP {response.status_code}",
                reason="connection_error",
            )
        try:
            body = response.json()
            content = body["message"]["content"]
        except (ValueError, KeyError, TypeError) as error:
            raise InvalidModelOutputError(
                "Resposta do Ollama sem conteúdo", reason="schema_error"
            ) from error
        if not isinstance(content, str):
            raise InvalidModelOutputError(
                "Conteúdo do Ollama não é texto", reason="schema_error"
            )
        return content

