"""Run the five fixture-based AI evaluations and print the results as JSON.

Usage, from ``backend/``::

    uv run --python 3.13 --with openai-agents python -m evals.run --out <file.json>

Exit status is 0 when all five evaluations pass and 1 otherwise. The status is
for the local run only; this is not a pull-request gate.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

from app.destination_knowledge.extraction import DEFAULT_CONFIG

from .cases import EVAL_CASE_IDS, load_eval_cases
from .checks import EVALUATIONS, run_check
from .harness import default_service, run_case, sdk_version


def evaluate(case_ids_order: tuple[str, ...] = EVAL_CASE_IDS) -> dict[str, Any]:
    """Run every evaluation once and collect the results.

    Args:
        case_ids_order: Case IDs to run, in order. Defaults to the five approved cases.

    Returns:
        A JSON-compatible report with the SDK version, model configuration and per-case results.
    """
    cases = load_eval_cases()
    service = default_service()
    specs = {spec.case_id: spec for spec in EVALUATIONS}
    results: list[dict[str, Any]] = []
    for case_id in case_ids_order:
        case = cases[case_id]
        spec = specs[case_id]
        observed = run_case(case, service)
        if observed.draft is None:
            passed, failures = False, [
                (
                    "harness: run_extraction não foi chamada"
                    if observed.error is None
                    else f"harness: {observed.error}"
                )
            ]
            mode = None
            candidates: list[dict[str, Any]] = []
        else:
            passed, failures = run_check(spec, observed.draft, case.report)
            mode = observed.draft["mode"]
            candidates = [
                {
                    "field": c["field"],
                    "value": c["value"],
                    "provenance": c["provenance"],
                    "status": c["status"],
                }
                for c in observed.draft["candidate_fields"]
            ]
        results.append(
            {
                "case_id": case_id,
                "category": case.category,
                "split": case.split,
                "behavior": spec.behavior,
                "expected_behavior": case.expected_behavior,
                "mode": mode,
                "passed": passed,
                "failures": failures,
                "tool_calls": observed.tool_calls,
                "candidate_fields": candidates,
                "unknown_fields": (
                    [u["field"] for u in observed.draft["unknowns"]]
                    if observed.draft
                    else []
                ),
                "agent_output": observed.agent_output,
                "harness_error": observed.error,
            }
        )
    return {
        "sdk": {"name": "openai-agents", "version": sdk_version()},
        "model_config": {
            "runtime": DEFAULT_CONFIG.runtime,
            "endpoint": "http://localhost:11434/v1 (harness) and "
            f"{DEFAULT_CONFIG.base_url} (extraction)",
            **DEFAULT_CONFIG.as_model_config(),
        },
        "passed_count": sum(1 for r in results if r["passed"]),
        "total": len(results),
        "results": results,
    }


def main(argv: list[str] | None = None) -> int:
    """Command-line entry point.

    Args:
        argv: Arguments, or ``None`` to read ``sys.argv``.

    Returns:
        Process exit status: 0 when every evaluation passed, 1 otherwise.
    """
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, help="Write the JSON report to this file.")
    args = parser.parse_args(argv)
    report = evaluate()
    text = json.dumps(report, ensure_ascii=False, indent=2)
    if args.out:
        args.out.write_text(text + "\n", encoding="utf-8")
    sys.stdout.buffer.write((text + "\n").encode("utf-8"))
    return 0 if report["passed_count"] == report["total"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
