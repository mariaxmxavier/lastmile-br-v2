# lastmile-br-v2

AI-powered last-mile delivery platform with courier assistance, gamification and AI evaluation.

V2 is an MVP for the S05 package (simulated rewards, reward tiers, cross-platform earnings comparison, collaborative destination reports, assisted extraction with human review) and its S01 baseline, both started from the same synthetic facts. All values are synthetic test data from `data/dataset/`. This is not a production launch and makes no business-impact claims.

- Product spec: `docs/product/v2-spec.md`
- Architecture decision: `docs/adr/0002-v2-application-architecture.md`
- Contract (API): `docs/api/contract.md`
- Verification report: `docs/report/s01-s05-report.md`

## Run everything

```powershell
python main.py
```n
With no arguments `main.py` installs what is missing, then starts the API (:8000), the courier app (:3000), the presentation deck from `../lastmile-br-presentation/my-deck` (:4176), and public Cloudflare quick-tunnel links for the app and the deck. Each start uses a fresh SQLite database seeded from `data/dataset`. Options: `--no-share` (local only), `--no-presentation`, `--api-only`, `--skip-install`, `--extraction-mode live|fixture|manual`, `--api-port/--app-port/--deck-port`. Public links need `cloudflared` and last only while the process runs. Ctrl+C stops everything.

## Requirements

- Windows 11 with PowerShell 7+ (commands below use PowerShell; Git Bash also works for the same commands)
- Python 3.13 managed by [uv](https://docs.astral.sh/uv/) (`uv run --python 3.13 ...`)
- Node.js 20+ with npm
- Optional, for live extraction only: [Ollama](https://ollama.com) serving `llama3.2:3b`

## Ports

| Service | Port | Set by |
| --- | --- | --- |
| Backend (FastAPI) | `8000` | `LASTMILE_PORT` (used by `python -m app.main`) or `--port` on `uvicorn` |
| Frontend (Next.js) | `3000` | Next.js default (`npm run dev`) |
| Ollama (optional) | `11434` | `DEFAULT_OLLAMA_BASE_URL` in `backend/app/destination_knowledge/extraction/config.py` |
| E2E backend / frontend | `8100` / `3100` | `E2E_API_PORT` / `E2E_WEB_PORT` (`frontend/playwright.config.ts`). Kept off the defaults so another project's server on 8000 or 3000 is never reused. |

## Environment variables

Every backend value has a local default, so the backend starts with no setup.

| Variable | Used by | Default | Purpose |
| --- | --- | --- | --- |
| `LASTMILE_DB` | backend | `backend/lastmile.db` | SQLite file path |
| `LASTMILE_DATASET_DIR` | backend | `data/dataset` | Research dataset loaded into SQLite and used for fixtures |
| `LASTMILE_FRONTEND_ORIGIN` | backend | `http://localhost:3000` | CORS origin allowed for the Next.js app |
| `LASTMILE_PORT` | backend | `8000` | Port when started with `python -m app.main` |
| `NEXT_PUBLIC_API_BASE_URL` | frontend | unset | Unset: fixture mode (contract examples, no network). Absolute URL such as `http://127.0.0.1:8000`: live mode. |
| `LASTMILE_DEMO_API_ORIGIN` | frontend (`next.config.mjs`) | `http://127.0.0.1:8000` | Target of the Next.js rewrites used when `NEXT_PUBLIC_API_BASE_URL=/api` |
| `LASTMILE_TUNNEL_HOST` | frontend (`next.config.mjs`) | unset | Extra allowed dev origin, for a tunnel |

`NEXT_PUBLIC_*` values are inlined at build/dev start, so restart `npm run dev` after changing them.

## Setup and run

### Backend

```powershell
cd backend
uv sync --python 3.13
uv run --python 3.13 uvicorn app.main:app --port 8000
```

On first start the app creates the SQLite database and loads the dataset. Health check: `http://127.0.0.1:8000/health`.

To reset the demo database to the starting facts, call `POST /api/demo/reset` (or use the scenario reset in the frontend console).

### Frontend (fixture mode, no backend)

```powershell
cd frontend
npm ci
npm run dev
```

Open `http://localhost:3000`.

### Frontend (live mode, against the backend)

```powershell
cd frontend
$env:NEXT_PUBLIC_API_BASE_URL = "http://127.0.0.1:8000"
npm run dev
```

The backend must allow the origin shown in the browser (`LASTMILE_FRONTEND_ORIGIN`, default `http://localhost:3000`). Set `LASTMILE_FRONTEND_ORIGIN` before starting the backend if you use another origin.

The `/api` demo proxy (`NEXT_PUBLIC_API_BASE_URL=/api`) rewrites only the paths listed in `frontend/next.config.mjs`. Those rules cover the V1-style service paths and `/api/health`, not the V2 routes such as `/api/scenario` or `/api/couriers/...`. For V2 live mode, use the absolute backend URL above.

### Extraction (optional live model)

Live extraction calls a local Ollama server with the pinned configuration (`llama3.2:3b`, temperature 0, prompt `extraction-pt-v1`).

```powershell
ollama pull llama3.2:3b
ollama serve
```

If Ollama is unreachable or its output is invalid, the backend falls back to a research fixture with matching text, and then to a manual draft with every field unknown. Each draft reports its `mode` (`live`, `fixture` or `manual_fallback`).

## Tests

Backend (pytest, 269 tests, uses a temporary SQLite database seeded from the dataset):

```powershell
cd backend
uv run --python 3.13 pytest
```

Frontend unit and component tests (Vitest, 267 tests in 25 files, jsdom):

```powershell
cd frontend
npm test
```

Type check:

```powershell
cd frontend
npm run typecheck
```

### End-to-end walkthroughs (Playwright, mobile viewport)

Mobile specs (S01, S05, pending review, optional live extraction) run in Chromium at 390x844 against the real FastAPI backend and the Next.js dev server. Playwright starts both, each on an isolated SQLite file under `frontend/test-results/e2e/`.

```powershell
cd frontend
npm run test:e2e
```

Set `E2E_EXTRACTION_MODE=live` to use the local Ollama model (default is fixture mode; the live spec is skipped without it). Ports are `8100` and `3100` by default; existing servers on those ports are not reused. Also `frontend/src/features/simulation/scenarios.e2e.test.ts` is a Vitest scripted playback (fetch stubbed), which is separate from the browser suite.

### Evals

`backend/evals/` runs the five fixture-based extraction cases from `data/dataset/ai-evaluation/cases.jsonl` through an OpenAI Agents SDK harness against the app's real extraction service. Pass/fail is decided by deterministic checks, not by a model judge. Results and configuration are in `docs/evaluation/ai-evaluation.md`.

```powershell
cd backend
uv run --python 3.13 --with pytest pytest evals/test_checks.py
uv run --python 3.13 --with openai-agents python -m evals.run --out <file.json>
```

Latest local run: 4 of 5 passed with `llama3.2:3b` and prompt `extraction-pt-v2`; GOLD-004 fell back to manual entry (see the evaluation doc). Extraction quality is not established beyond these five cases.

### Contracts

The V2 contract is generated from the FastAPI app. `npm run gen:api` (in `frontend/`) runs `backend/scripts/export_openapi.py` to write `docs/api/openapi.json`, then runs openapi-typescript to write `frontend/src/api/v2/generated.ts`. `npm run lint:contracts` fails if either file is stale against the app. Requires `uv` and the backend environment. The V1 `src/api/generated/` clients remain only because V1 screens still import them.

## Project layout

```
backend/
  app/
    main.py              FastAPI app factory; mounts routers under /api
    config.py            environment settings
    db.py                SQLite schema and dataset loader (scenario reset)
    earnings/            platform earnings comparison (fictional platforms, equivalent time slot)
    rewards/             simulated rewards, reward tiers, experimental rules
    destination_knowledge/
      extraction/        model adapter (Ollama), fixtures, validation, drafts
      ...                destinations, guidance, reports, redaction, review
    scenarios/           S01/S05 state and demo reset
    shared/              money, provenance, feature flags, guards
  tests/                 pytest suites (architecture, seed parity, workflow, extraction, ...)
frontend/
  src/
    app/                 Next.js App Router pages (/, /rota, /rotas, /assistente, /ganhos, /missoes, /perfil)
    features/            screen modules: home, routes, assistant, reports, earnings, missions, profile, scenario, simulation
    api/                 client with fixture/live modes, generated OpenAPI types and fixtures
    ui/                  shared components and tokens (reused from V1)
  scripts/               contract lint, API type generation, fixture loader
data/
  dataset/               vendored research dataset (read-only; see data/dataset/README.md)
  SOURCE.txt             source commit of the dataset
docs/
  adr/, product/, api/, architecture/, report/
```

## Data and provenance

- `data/` is read-only and comes from `lastmile-research` (see `data/SOURCE.txt`).
- Every record carries a provenance label: `synthetic`, `reported`, `verified`, `derived` or `real_aggregate`. Unknown values stay null and are never filled with zero or with an invented value.
- S01 and S05 start from the same couriers, sessions, deliveries and destinations. Only the feature flags in `data/dataset/scenarios/<id>.json` differ.
- Nothing in this repository establishes real earnings, retention, incremental orders or contribution margin.

## Limitações

Facts about the research inputs. These are not results of this V2 repository:

1. Research evaluation: qwen3:8b passed 13 of 20 cases (extraction 9/10, retrieval 1/5, safety 3/5). This is provisional, because the prompt was tuned after all cases had been seen.
2. Courier reports: gpt-6-luna both wrote and reviewed them, so the review is not independent. This was noted when closing research issues #4 and #1.
3. The dataset is synthetic, and no business impact was measured.

V2 results are separate from these facts. The five-case V2 extraction evaluation ran `llama3.2:3b` and passed 4 of 5 (see `docs/evaluation/ai-evaluation.md`). It does not measure the research evaluation above.
