"""Pinned configuration for the local extraction model.

The values here are the configuration used for evaluation. They are exposed
in every draft as ``model_config`` so a reviewer can see what produced it.
"""

from __future__ import annotations

import os
from dataclasses import dataclass

DEFAULT_OLLAMA_BASE_URL = "http://localhost:11434"
DEFAULT_MODEL = "llama3.2:3b"
DEFAULT_PROMPT_VERSION = "extraction-pt-v2"
DEFAULT_TIMEOUT_SECONDS = 120.0
DEFAULT_SEED = 7
EXTRACTION_MODES = ("live", "fixture", "manual")
DEFAULT_EXTRACTION_MODE = "live"


def default_extraction_mode() -> str:
    """Read ``LASTMILE_EXTRACTION_MODE`` (``live``, ``fixture`` or ``manual``).

    Returns:
        The configured mode, or ``live`` when unset.

    Raises:
        ValueError: If the variable holds an unsupported value.
    """
    value = os.environ.get("LASTMILE_EXTRACTION_MODE", "").strip().lower()
    if not value:
        return DEFAULT_EXTRACTION_MODE
    if value not in EXTRACTION_MODES:
        raise ValueError(
            f"LASTMILE_EXTRACTION_MODE inválido: {value!r}; use live, fixture ou manual"
        )
    return value


def config_from_env() -> "ExtractionConfig":
    """Build a config from ``LASTMILE_OLLAMA_URL``, ``LASTMILE_OLLAMA_MODEL``,
    ``LASTMILE_EXTRACTION_TIMEOUT`` (seconds) and ``LASTMILE_EXTRACTION_SEED``.

    Returns:
        An ``ExtractionConfig`` with defaults for unset variables.
    """
    env = os.environ
    return ExtractionConfig(
        base_url=env.get("LASTMILE_OLLAMA_URL") or DEFAULT_OLLAMA_BASE_URL,
        model=env.get("LASTMILE_OLLAMA_MODEL") or DEFAULT_MODEL,
        timeout_seconds=float(
            env.get("LASTMILE_EXTRACTION_TIMEOUT") or DEFAULT_TIMEOUT_SECONDS
        ),
        seed=int(env.get("LASTMILE_EXTRACTION_SEED") or DEFAULT_SEED),
    )


@dataclass(frozen=True)
class ExtractionConfig:
    """Settings for one extraction runtime.

    Attributes:
        runtime: Runtime name. Only ``ollama`` is implemented.
        base_url: Ollama HTTP endpoint.
        model: Model tag served by Ollama.
        temperature: Sampling temperature. Pinned to ``0`` for repeatable output.
        timeout_seconds: Per-request timeout for the model call (default 120 s).
        seed: Sampling seed sent to Ollama for determinism.
        prompt_version: Version label of the extraction prompt.
        prompt_sha256: SHA-256 of a prompt file. The prompt lives in code, not
            in a file, so this stays ``None``.
    """

    runtime: str = "ollama"
    base_url: str = DEFAULT_OLLAMA_BASE_URL
    model: str = DEFAULT_MODEL
    temperature: float = 0.0
    timeout_seconds: float = DEFAULT_TIMEOUT_SECONDS
    seed: int = DEFAULT_SEED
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
            "seed": self.seed,
            "prompt_version": self.prompt_version,
            "prompt_sha256": self.prompt_sha256,
            "sdk": None,
        }


DEFAULT_CONFIG = ExtractionConfig()

