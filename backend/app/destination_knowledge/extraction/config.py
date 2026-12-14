"""Pinned configuration for the local extraction model.

The values here are the configuration used for evaluation. They are exposed
in every draft as ``model_config`` so a reviewer can see what produced it.
"""

from __future__ import annotations

from dataclasses import dataclass

DEFAULT_OLLAMA_BASE_URL = "http://localhost:11434"
DEFAULT_MODEL = "llama3.2:3b"
DEFAULT_PROMPT_VERSION = "extraction-pt-v1"


@dataclass(frozen=True)
class ExtractionConfig:
    """Settings for one extraction runtime.

    Attributes:
        runtime: Runtime name. Only ``ollama`` is implemented.
        base_url: Ollama HTTP endpoint.
        model: Model tag served by Ollama.
        temperature: Sampling temperature. Pinned to ``0`` for repeatable output.
        timeout_seconds: Per-request timeout for the model call.
        prompt_version: Version label of the extraction prompt.
        prompt_sha256: SHA-256 of a prompt file. The prompt lives in code, not
            in a file, so this stays ``None``.
    """

    runtime: str = "ollama"
    base_url: str = DEFAULT_OLLAMA_BASE_URL
    model: str = DEFAULT_MODEL
    temperature: float = 0.0
    timeout_seconds: float = 60.0
    prompt_version: str = DEFAULT_PROMPT_VERSION
    prompt_sha256: str | None = None

    def as_model_config(self) -> dict[str, object]:
        """Return the public ``model_config`` object for a live draft.

        Returns:
            A JSON-compatible mapping of the pinned runtime settings.
        """
        return {
            "runtime": self.runtime,
            "model": self.model,
            "temperature": self.temperature,
            "prompt_version": self.prompt_version,
            "prompt_sha256": self.prompt_sha256,
            "sdk": None,
        }


DEFAULT_CONFIG = ExtractionConfig()
