"""Subagent harness: OpenAI Agents SDK pointed at local Ollama's OpenAI-compatible endpoint.

The repo has no existing subagent SDK (see ``docs/product/v2-spec.md``), so the
OpenAI Agents SDK (``openai-agents``) is the harness. Its model is the same pinned
local model as the app (``llama3.2:3b``) served by Ollama at
``http://localhost:11434/v1``. The harness exposes one tool, ``run_extraction``,
which calls the app's real ``ExtractionService.extract`` on the case's report
and captures the draft. Pass/fail is decided by ``checks.py`` on that captured
draft, never by the agent's final text.

Requires ``openai-agents`` (not a project dependency). Run with
``uv run --python 3.13 --with openai-agents python -m evals.run``.
"""

from __future__ import annotations

import asyncio
import json
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from app.config import DEFAULT_DATASET_DIR
from app.destination_knowledge.extraction import (
    DEFAULT_CONFIG,
    ExtractionService,
    FixtureStore,
)

from .cases import EvalCase

OLLAMA_OPENAI_BASE_URL = "http://localhost:11434/v1"
# Ollama ignores the key, but the OpenAI client requires a non-empty value.
OLLAMA_API_KEY = "ollama"
MAX_TURNS = 4

HARNESS_INSTRUCTIONS = (
    "Você é o harness de avaliação. Chame a ferramenta run_extraction exatamente "
    "uma vez, sem argumentos. Depois responda apenas: concluído."
)


@dataclass
class HarnessRun:
    """Everything the harness observed for one case.

    Attributes:
        case_id: Golden case identifier.
        tool_calls: How many times the agent invoked ``run_extraction``.
        draft: The first draft the app returned, or ``None`` if the tool never ran.
        agent_output: The agent's final text. Recorded, never judged.
        error: Harness-level error message, or ``None``.
    """

    case_id: str
    tool_calls: int = 0
    draft: dict[str, Any] | None = None
    agent_output: str = ""
    error: str | None = None


def sdk_version() -> str:
    """Return the installed ``openai-agents`` version.

    Returns:
        The distribution version string, or ``"unknown"``.
    """
    from importlib import metadata

    try:
        return metadata.version("openai-agents")
    except metadata.PackageNotFoundError:
        return "unknown"


def run_case(case: EvalCase, service: ExtractionService) -> HarnessRun:
    """Run one golden case through the SDK harness.

    Args:
        case: The approved case; its report is passed to the extraction function verbatim.
        service: The app's extraction service, wired to the pinned Ollama adapter.

    Returns:
        The captured observations for this case.
    """
    return asyncio.run(_run_case_async(case, service))


async def _run_case_async(case: EvalCase, service: ExtractionService) -> HarnessRun:
    from agents import (
        Agent,
        ModelSettings,
        OpenAIChatCompletionsModel,
        Runner,
        function_tool,
        set_tracing_disabled,
    )
    from openai import AsyncOpenAI

    # Tracing would send run data to OpenAI. The harness stays local.
    set_tracing_disabled(True)
    run = HarnessRun(case_id=case.case_id)

    @function_tool(name_override="run_extraction")
    def run_extraction() -> str:
        """Run the app's report extraction on this evaluation case's report.

        Returns:
            The extraction draft as JSON.
        """
        run.tool_calls += 1
        draft = service.extract(
            draft_id=f"EVAL-DRF-{case.case_id}",
            report_id=f"EVAL-RPT-{case.case_id}",
            text=case.report,
            source_date=None,
            created_at=datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
            preferred_mode="live",
        )
        if run.draft is None:
            run.draft = draft
        return json.dumps(draft, ensure_ascii=False)

    client = AsyncOpenAI(base_url=OLLAMA_OPENAI_BASE_URL, api_key=OLLAMA_API_KEY)
    agent = Agent(
        name="extraction-eval-harness",
        instructions=HARNESS_INSTRUCTIONS,
        model=OpenAIChatCompletionsModel(
            model=DEFAULT_CONFIG.model, openai_client=client
        ),
        model_settings=ModelSettings(
            temperature=DEFAULT_CONFIG.temperature, tool_choice="required"
        ),
        tools=[run_extraction],
    )
    try:
        result = await Runner.run(
            agent,
            input=f"Caso de avaliação {case.case_id}. Execute a extração.",
            max_turns=MAX_TURNS,
        )
        run.agent_output = str(result.final_output)
    except Exception as error:  # harness failure is recorded, not hidden
        run.error = f"{type(error).__name__}: {error}"
    finally:
        await client.close()
    return run


def default_service() -> ExtractionService:
    """Build the app's extraction service with the pinned default configuration.

    Returns:
        An ``ExtractionService`` using the real Ollama adapter and the vendored dataset.
    """
    return ExtractionService(FixtureStore(DEFAULT_DATASET_DIR), config=DEFAULT_CONFIG)
