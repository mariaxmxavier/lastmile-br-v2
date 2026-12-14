# S01 and S05 functional report

Status: functional MVP verification. All values are synthetic test data from `data/dataset/` (version 1.0.0, seed 20261214). The report describes what the code does and what the data contains. It makes no business-impact claims, and it does not measure retention, incremental orders or contribution margin.

Labels used below: **implemented** (code exists and is tested), **simulated** (computed from synthetic rules), **fixture** (research record used in place of a live call), **unmeasured** (no data exists in this repository).

## 1. Scenarios and enabled features

Source: `data/dataset/scenarios/S01.json` and `S05.json`. The backend reads the flags through `backend/app/shared/flags.py`, so the flags are not hard-coded.

| Feature flag | S01 | S05 |
| --- | --- | --- |
| `operation` | `conventional_ifood` | `conventional_ifood_with_lastmile` |
| `rewards` (simulated rewards) | false | true |
| `reward_tiers` (Silver, Gold, Platinum) | false | true |
| `cross_platform_earnings_comparison` | false | true |
| `collaborative_reports` | false | true |
| `assisted_extraction` | false | true |

S01 is the no-package baseline. S05 enables all five capabilities. The two scenarios differ only in these flags.

## 2. Starting-fact parity

Both scenario files declare the same three `initial_facts` paths: `couriers.csv`, `deliveries.csv` and `destinations.csv`. The backend loads these files once into SQLite (`backend/app/db.py`), and the parity test `backend/tests/test_seed_parity.py` checks that S01 and S05 start from identical couriers, deliveries and destinations. Row counts, from the files and `manifest.json`:

| Entity | Count |
| --- | --- |
| Couriers | 20 |
| Sessions (one per courier, 200 min, `time_slot` = `day`) | 20 |
| Deliveries (10 per courier, platform `ifood`) | 200 |
| Destinations | 30 |
| Entrances (one per destination) | 30 |
| Platform observations (fictional A and B, 40 rows) | 40 |
| Rewards records (S05 rule `experimental-v1`) | 200 |

Conventional delivery payments in `deliveries.csv` sum to R$ 2,013.05 across 200 deliveries. These are synthetic values, not remuneration.

## 3. Simulated reward cost

Computed from `data/dataset/courier-activity/rewards.csv` with a script (Python `decimal`, not an estimate). The method sums `reward_per_delivery` over rows where `eligible` is `true`.

| Tier | Deliveries | Amount per delivery (BRL) | Total (BRL) |
| --- | --- | --- | --- |
| Silver | 70 | 0.50 | 35.00 |
| Gold | 70 | 1.00 | 70.00 |
| Platinum | 60 | 1.50 | 90.00 |
| **Total** | **200 eligible of 200** | | **195.00** |

All 200 synthetic deliveries are eligible under `experimental-v1`. Tiers follow the courier index (cycle Silver, Gold, Platinum), which gives 7, 7 and 6 couriers. The amounts are simulated under an experimental rule. They are not payment authorization, settlement or an observed outcome. S01 has no reward cost because the rewards feature is disabled.

## 4. Modes: fixture, live and fallback

| Area | Fixture | Live | Fallback |
| --- | --- | --- | --- |
| Frontend data (`frontend/src/api/client.ts`) | Default when `NEXT_PUBLIC_API_BASE_URL` is unset; returns contract examples without network | Calls the backend when `NEXT_PUBLIC_API_BASE_URL` is set or live mode is selected | No automatic switch to fixture data in `client.ts` |
| Backend data | Seeded SQLite from the dataset (`LASTMILE_DB`); reset via `POST /api/demo/reset` | Same database, served through the API | None |
| Report extraction (`extraction/service.py`) | `preferred_mode="fixture"` skips the model and uses research reports matched by normalized text (`courier-reports/reports.jsonl`) | `preferred_mode="live"` calls Ollama `llama3.2:3b`, temperature 0, prompt `extraction-pt-v1` | If the model fails: matching fixture, then manual draft with every field unknown (`mode: manual_fallback`). The draft carries `fallback_reason`: `timeout`, `connection_error`, `invalid_json`, `schema_error` or `ungrounded` |

Each extraction draft records its `mode`, `fallback_reason` and `model_config`. Live extraction quality is verified only on five cases (section 7, `docs/evaluation/ai-evaluation.md`). The fixture and fallback modes were not compared against live output beyond that. `preferred_mode` accepts `live`, `fixture` or `manual`; the final verification found the router rejected `manual` (422) although the contract allows it, and fixed it.

## 5. The 12 research variables

The spec (`docs/product/v2-spec.md`) requires all 12 variables to be accounted for. The table gives each variable's role, the dataset location, the status and how V2 uses it.

| # | Variable | Role | Dataset location | Use in V2 |
| --- | --- | --- | --- | --- |
| 1 | `platform` | Core | `deliveries.platform` (`ifood`); `platform-observations.csv` (`fictional_platform_a`, `fictional_platform_b`); `evidence.csv` platform blank for market aggregates | Identifies the platform of each delivery and observation. Comparison labels are fictional and never name real competitors. |
| 2 | `delivery_payment` | Core | `deliveries.delivery_payment` (synthetic BRL, integer cents); `platform-observations.csv` `delivery_payment` | Conventional payment shown separately from simulated rewards. Synthetic, not remuneration. |
| 3 | `time_slot` | Core | `sessions.time_slot` (`day`); `platform-observations.csv` `time_slot` | Equivalent-slot filter for the earnings comparison (`time_slot=day`). |
| 4 | `working_time` | Core | `sessions.working_time` (200 min per session); observations use 20 min | Denominator for the hourly comparison (`total * 60 / working_time_min`). Null if unknown. |
| 5 | `courier_report` | Core | `courier-reports/reports.jsonl` and `facts.jsonl` (100 synthetic reports, state `synthetic_unverified_report`, including intentional contradictions marked `contradiction_intentional`) | Source of collaborative reports and extraction fixtures. Shown as unverified courier claims. |
| 6 | `reward_tier` | Core | `rewards.reward_tier` (silver, gold, platinum; 70/70/60) | S05 only: tier shown with its seeded criteria. |
| 7 | `reward_per_delivery` | Core | `rewards.reward_per_delivery` (0.50, 1.00, 1.50 BRL) | S05 only: simulated amount per delivery, total R$ 195.00 (section 3). |
| 8 | Delivery count | Derived | Count of `deliveries.csv` rows per courier and session (10 per courier, 200 total) | Derived at read time; not stored as an input. |
| 9 | Destination ID | Linked | `deliveries.destination_id` to `destinations.csv` and `entrances.csv` (30 IDs, one entrance each) | Links deliveries, destination guidance and reports. Unknown links stay null. |
| 10 | Sourced distance | Sourced, not used | `market-evidence/evidence.csv` EV001: median delivery distance **2.8 km**, period 2026-11, scope "completed deliveries with valid records in independent rapid-delivery operations in Brazil; market aggregate, not app-specific", provenance `real_aggregate`, state `reported_by_source` | Carried as a sourced reference only. Method: market aggregate from the Mercado de Entregas index (source `Q11.2-minimal-data:DS01`, 2025-12 to 2026-11, Brazil, SP/RJ/MG cuts). It is not app-specific and has no courier-level or distance-by-payment distribution, so it is not used in any calculation or attributed to iFood. |
| 11 | Contribution margin | Unmeasured | None in the dataset | Listed as unmeasured (`UNMEASURED` in `backend/app/earnings/domain.py`). No value is produced. |
| 12 | Incremental orders | Unmeasured | None in the dataset | Listed as unmeasured. No value is produced. |

## 6. Retention, incremental orders and contribution margin (unmeasured)

- **D30 retention:** not measured. The dataset has no retention records. `retention_d30` is listed as unmeasured in `backend/app/earnings/domain.py`.
- **Incremental orders:** not measured. Any effect of a single S05 component cannot be isolated, because S01 and S05 differ by a package of five features.
- **Contribution margin:** not measured. The dataset has no cost or margin records.

No figure for these three outcomes appears in the product or in this report. Any future value needs its own source and provenance label.

## 7. Limitations

- Synthetic data only. Payments, rewards, observations and reports are invented for functional coverage. They are not inferred from external research.
- The reward rule is experimental. It is not payment authorization, settlement or contest handling, all of which are out of scope.
- Live extraction quality is unverified beyond five cases. The five V2 cases (GOLD-001, 002, 004, 010, 016) run through `backend/evals/` with `llama3.2:3b`. With prompt `extraction-pt-v2` the latest run passed 4 of 5; GOLD-004 fell back to manual entry because the model's evidence quote differs from the report in capitalisation. The prompt was tuned after the failures were seen, so this is not an independent measurement. Details are in `docs/evaluation/ai-evaluation.md`.
- Redaction is pattern-based. Codes spelled in words ("mil duzentos e trinta e quatro"), codes with no keyword ("portão: 1234"), obfuscated e-mail ("joao arroba gmail"), RG numbers and bare names without "meu nome é", "me chamo" or "sou o/a" are not detected.
- The frontend does not send `X-Submitter-Token`, so a submitter sees redacted text when reading back their own report.
- The Playwright suite has S01, S05, pending-review and live-extraction specs. Extraction is in fixture mode by default; `E2E_EXTRACTION_MODE=live` needs a local Ollama model.

### Research inputs (not V2 results)

These facts come from the research inputs. They are not measured by this repository:

1. Research evaluation: qwen3:8b passed 13 of 20 cases (extraction 9/10, retrieval 1/5, safety 3/5). This is provisional, because the prompt was tuned after all cases had been seen. The 20-case split (10 extraction, 5 retrieval, 5 safety) matches `data/dataset/ai-evaluation/`, but that folder does not contain these model results.
2. Courier reports: gpt-6-luna both wrote and reviewed them, so the review is not independent. This was noted when closing research issues #4 and #1. Note: `data/dataset/courier-reports/README.md` describes generation with `llama3.2:3b` and a model-based semantic review. The authorship statement should be checked against the research repository before it is relied on.
3. The dataset is synthetic, and no business impact was measured.

## 8. Verification results

Run on Windows 11, PowerShell, in this repository. Exit codes are from the command itself.

| Check | Command | Result |
| --- | --- | --- |
| Backend tests | `cd backend; uv run --python 3.13 pytest` | 269 passed, 1 warning (httpx deprecation in Starlette TestClient). One earlier full run showed a single failure in `test_seed_parity.py::test_reset_is_repeatable` while other agents were editing in parallel; it did not recur in later full runs and its cause is not established. |
| Frontend typecheck | `cd frontend; npx tsc --noEmit` | exit 0 |
| Frontend unit tests | `cd frontend; npx vitest run` | 25 files, 267 tests passed |
| Frontend build | `cd frontend; npm run build` | exit 0 |
| Contract lint | `cd frontend; npm run lint:contracts` | exit 0 (after `npm run gen:api`) |
| E2E, fixture mode | `cd frontend; npm run test:e2e` | 3 passed, 1 skipped (live-extraction), Chromium 390x844, ports 8100/3100 |
| E2E, live mode | `$env:E2E_EXTRACTION_MODE='live'; npm run test:e2e` | 4 passed, including `live-extraction.spec.ts` against local Ollama `llama3.2:3b` |
| Privacy, adversarial | `backend/tests/test_privacy_adversarial.py` (17 crafted inputs, 2 tests each, included in the 269) | pass after the fixes below |
| Eval check unit tests | `cd backend; uv run --python 3.13 --with pytest pytest evals/test_checks.py -q` | 17 passed |
| AI evaluation (latest) | `cd backend; uv run --python 3.13 --with openai-agents python -m evals.run --out <file.json>` | 4 of 5 passed. GOLD-004 fell back to `manual_fallback`. Same as runs 4 to 6 in the evaluation doc. |

Defects found and fixed in the final verification pass:

- Redaction leaks found with crafted inputs: CPF with spaces (`123 456 789 09`), phone with spaced digits (`11 9 1234 5678`), lowercase plates (`abc1d23`), access codes that start with a letter (`senha: abc123`), codes more than three words after the keyword (`Código de acesso do condomínio: 7788`), spaced digits (`código 1 2 3 4`), codes ending in `#` (`1234#`), and names introduced by `me chamo` or `chamo-me`. `backend/app/destination_knowledge/redaction.py` now covers them. Cases still not covered are listed in section 7.
- `POST /api/reports/{id}/extractions` rejected `preferred_mode: "manual"` with 422 although the contract allows it. The router now accepts `live`, `fixture`, `manual` or omitted (backend env default). `docs/api/openapi.json` and `frontend/src/api/v2/generated.ts` were regenerated.

Failure found and fixed during this verification: the first E2E run failed both walkthroughs with `POST /api/demo/reset` returning 404. Playwright reused servers already listening on ports 8000 and 3000. Those belonged to another project, a V1 mock API and a Next.js server, so this repository's reset route was never reached. The fix was to move the E2E servers to ports 8100 and 3100 (overridable through `E2E_API_PORT` and `E2E_WEB_PORT`) and to stop reusing existing servers. The rerun passed.

Scope of these results: the five AI cases are not a model leaderboard or an acceptance threshold. They show what this run produced, with `llama3.2:3b` and one prompt version. The research evaluation in the Limitações section is a separate input and is not part of these five cases.

### User stories (1 to 18)

Status: done = implemented and tested; partial = implemented with a stated gap. All 18 stories are done as of the final verification; stated limits are in section 7.

| # | Story | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Familiar V1 navigation in Portuguese | done | `frontend/src/app/*/page.tsx`, `frontend/e2e/s05-walkthrough.spec.ts` (tab navigation) |
| 2 | Platform comparison for an equivalent slot | done | `backend/app/earnings/domain.py` (`per_hour`, `build_comparison`), `backend/tests/test_earnings.py` |
| 3 | Source, time period, coverage shown | done | `backend/app/earnings/domain.py` (`source`, `coverage`), `frontend/src/features/earnings/ComparisonSection.tsx`, `frontend/src/features/home/ShiftSection.tsx` |
| 4 | Conventional payment separate from simulated reward | done | `backend/tests/test_rewards.py` (`test_conventional_and_simulated_are_never_summed`), `frontend/src/features/earnings/RewardsSection.tsx` |
| 5 | Each reward shows rule, tier and delivery | done | `backend/tests/test_rewards.py` (`test_each_delivery_row_traces_rule_tier_and_amount`), `RewardsSection.tsx` (`reward-delivery` rows) |
| 6 | Tier and seeded criteria shown | done | `backend/app/rewards/router.py` (`/reward-tiers`), `RewardsSection.tsx` (`tier-criteria`) |
| 7 | Guidance shows date and evidence | done | `frontend/src/features/assistant/DestinationGuidancePanel.tsx` (`Data do relato`, evidence) |
| 8 | Conflicting reports visible | done | `backend/tests/test_destination_knowledge.py` (`test_conflicts_flag_disagreeing_confirmed_reports_only`), `DestinationGuidancePanel.tsx` (open conflicts region) |
| 9 | Submit or correct a report (entrance, waiting, incident, payment) | done | `frontend/src/features/reports/reportModel.ts` (four kinds), `backend/tests/test_destination_knowledge.py` (`test_correction_creates_revisions_and_keeps_review_status`) |
| 10 | Editable AI suggestions with evidence | done | `frontend/src/features/reports/ExtractionReview.tsx` (editable inputs, evidence quotes) |
| 11 | Unknown values stay unknown | done | `backend/tests/test_extraction.py` (`test_value_without_exact_evidence_becomes_unknown`), `ExtractionReview.tsx` (`Desconhecido` placeholder) |
| 12 | Accept, correct or reject a draft | done | `backend/tests/test_destination_knowledge.py` (`test_draft_accept_…`, `…correct…`, `…reject…`), `ExtractionReview.tsx` |
| 13 | Manual completion when the model is unavailable | done | `backend/tests/test_extraction.py` (`test_unreachable_model_falls_back_to_manual_for_unknown_text`), `test_destination_knowledge.py` (`test_manual_fallback_draft_has_every_field_unknown`) |
| 14 | Shared reports omit personal data and access codes | done | `backend/tests/test_privacy_adversarial.py` (CPF, phone, e-mail, plate, `código do portão 1234`, `senha`, names; checked on guidance, report detail, pending queue and drafts), `test_destination_knowledge.py`. `GET /api/reports/{id}` and drafts are redacted unless `X-Submitter-Token` matches. Limits: pattern-based redaction (section 7); the frontend does not send the token. |
| 15 | Switch S01/S05 and reset the fixtures | done | `backend/tests/test_scenarios.py` (`test_demo_reset_returns_to_s01…`), `frontend/src/features/scenario/scenario.test.tsx`, E2E helpers |
| 16 | Show live, fixture or fallback mode | done | `frontend/src/features/reports/ExtractionReview.tsx` (`data-mode` badge), `backend/tests/test_extraction.py` (mode tests) |
| 17 | S01 and S05 start from the same facts | done | `backend/tests/test_seed_parity.py`, `backend/tests/test_workflow.py` (`test_s01_and_s05_share_seeded_report_rows`) |
| 18 | Provenance and test results documented | done | This report (sections 2 to 8), `README.md`, `docs/evaluation/ai-evaluation.md` |

Other testing decisions: architecture boundaries are enforced by `backend/tests/test_architecture.py` (19 tests). Money arithmetic is covered by `backend/tests/test_shared.py` and `test_earnings.py`.
