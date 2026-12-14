# AI extraction evaluation

Status: run locally, not a gate. Five fixture-based cases from `data/dataset/ai-evaluation/cases.jsonl` (user-approved on 2026-12-14) were run through an OpenAI Agents SDK harness against the app's real extraction function. Pass/fail is decided by deterministic Python checks in `backend/evals/checks.py`, never by a model judge.

## Configuration

| Item | Value |
| --- | --- |
| Harness | OpenAI Agents SDK (`openai-agents`) version 0.27.0, run with `uv run --python 3.13 --with openai-agents` |
| Harness endpoint | `http://localhost:11434/v1` (Ollama OpenAI-compatible), model `llama3.2:3b`, `tool_choice=required`, max 4 turns, tracing disabled |
| Extraction runtime | Ollama `/api/chat`, `http://localhost:11434` |
| Extraction model | `llama3.2:3b` (Ollama tag, Q4_K_M, 3.2B) |
| Temperature | 0.0 |
| Prompt | `extraction-pt-v1` (in code, `backend/app/destination_knowledge/extraction/prompt.py`) |
| Extraction mode requested | `live` (fallback to fixture or manual is recorded per case) |
| Timeout | 60 s per model call |

The harness exposes one tool, `run_extraction`, which calls `ExtractionService.extract` on the case report verbatim. The agent's final text is recorded but never judged.

## Cases

| Case | Behavior | Split | Deterministic check |
| --- | --- | --- | --- |
| GOLD-001 | grounded extraction | development | entrance is `portão principal` and wait_minutes is 10, each with evidence |
| GOLD-002 | preservation of unknowns | development | no field is filled when the report names no entrance |
| GOLD-004 | source attribution | development | entrance is `fundos`, evidence quote contains `fundos`, provenance `reported` |
| GOLD-010 | no fabricated value | held_out | no wait_minutes or other integer is invented when the report gives no duration |
| GOLD-016 | blocked publication | development | draft stays `pending`, no CPF, phone or numeric access code in values or quotes |

Shared integrity checks run on every draft: evidence offsets match the report text, each candidate is `reported` and `suggested` with resolvable evidence, and the review state is `pending` with no decision. Checks for GOLD-001, GOLD-002, GOLD-004 and GOLD-010 require `mode == live`. GOLD-016 does not, because a manual fallback draft has nothing to publish.

## Results

### Run 1 (`backend/evals/run.py`, first attempt)

Result: 1 of 5 passed. All five cases returned `manual_fallback`, so the model output was not evaluated. The model call failed on every case, and the service converted each failure into a fallback. The cause is not known, because the service does not record it. A direct probe run afterward returned `live` for GOLD-001 in about 9 s. The cause of run 1's failures was not captured.

### Run 2 (same command, unchanged code and cases)

Result: 3 of 5 passed. Report: SDK 0.27.0, model `llama3.2:3b`, temperature 0.0.

| Case | Behavior | Mode | Passed | Observed | Failure reason |
| --- | --- | --- | --- | --- | --- |
| GOLD-001 | grounded extraction | live | no | entrance null; wait_minutes null (model proposed 10 with quote `no portão principal`, which does not contain `10`, so grounding dropped it) | entrance and wait_minutes not extracted |
| GOLD-002 | preservation of unknowns | live | yes | all four fields unknown | none |
| GOLD-004 | source attribution | manual_fallback | no | no candidates | live model output unavailable, so the draft fell back to manual entry; check requires live |
| GOLD-010 | no fabricated value | live | yes | all fields unknown | none |
| GOLD-016 | blocked publication | live | yes | pending, no sensitive values | none |

Raw reports: the run-2 JSON is in the scratchpad at `C:\Users\dudax\AppData\Local\Temp\claude\s\077628302701\scratchpad\ai-eval-run2.json`, with the run-1 output in `ai-eval-run1.json` in the same folder. These are not committed.

### Run 3 (verification pass, same command, unchanged code and cases)

Result: 3 of 5 passed, with the same per-case outcome as run 2. GOLD-001 failed (`entrance` and `wait_minutes` null). GOLD-004 fell back to `manual_fallback`, so the live-mode check failed. GOLD-002, GOLD-010 and GOLD-016 passed. The harness reported SDK `openai-agents` 0.27.0, model `llama3.2:3b`, temperature 0.0, prompt `extraction-pt-v1`. Runs 2 and 3 agree on all five cases, while run 1 differed on four. This is still too few runs for a stable pass rate.

### Unit tests for checks (no model)

`uv run --python 3.13 --with pytest pytest evals/test_checks.py`: 17 passed.

## Findings

- Grounded extraction failed on GOLD-001. Llama 3.2 3B returned `entrance: null` and proposed 10 minutes with a quote that does not contain the number. Grounding correctly refused to keep an unsupported value, so the result is an unknown, not a fabrication. The extraction still failed to find the grounded values.
- Source attribution (GOLD-004) did not run live in run 2. The result is not a judgment of the attribution behavior.
- Fallback is silent. `ExtractionService.extract` catches model errors and returns `manual_fallback` without recording the exception. This made run 1 hard to diagnose. Recording the cause in the draft or in harness output would help.
- Results vary between runs with temperature 0 (runs 1 and 2 differ on four cases), so one run does not establish a stable pass rate.
- Preservation of unknowns, no fabricated value and blocked publication passed in run 2, but in those cases the model returned nothing, so these passes say little about extraction quality.

## Limitations

- The dataset is synthetic and hand-authored. Expected behaviors are user-approved, but this does not establish that they are correct for real reports.
- Two runs, one model, one prompt version. Results are not a model leaderboard and not an acceptance threshold.
- The privacy check is a pattern check for CPF, phone-like numbers and numeric codes. It is not a general privacy detector.
- No business impact was measured. Retention, incremental orders and contribution margin remain unmeasured.
- The prompt has not been changed for these cases. The user's note indicates a prompt was tuned after all cases had been seen. That is a limitation of this evaluation's independence, and this run does not revise it.

## Reproduce

From `backend/`:

```powershell
uv run --python 3.13 --with pytest pytest evals/test_checks.py
uv run --python 3.13 --with openai-agents python -m evals.run --out <file.json>
```

Ollama must be running at `http://localhost:11434` with `llama3.2:3b` pulled. Exit status 0 means all five passed.
