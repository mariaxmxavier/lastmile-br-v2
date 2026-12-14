# V2 API contract (MVP)

Status: proposed for the S05 MVP. Implemented: scenario and demo endpoints. Other endpoints are specified here for the feature modules (`earnings`, `rewards`, `destination_knowledge`) to implement. The TypeScript mirror is `frontend/src/api/v2/types.ts`.

Scope source: `docs/product/v2-spec.md`, ADR-0002, `docs/architecture/v1-gaps-and-contracts.md`, `data/dataset/README.md`.

## Conventions

- Base path `/api`. JSON in and out. Timestamps are ISO 8601. Dataset timestamps are local wall time without a zone. API timestamps for runtime events (`reviewed_at`, `created_at`) are UTC with `Z`.
- Money is an object `{"amount": "8.47", "currency": "BRL"}`. `amount` is a string with exactly two decimal places. Integers in storage are cents; `amount` is never a float. Unknown money is `null`, never `0`.
- Every value that comes from data carries `provenance`, one of:
  - `synthetic`: invented research fixture data.
  - `reported`: a claim by a person or source. Not independently verified.
  - `verified`: confirmed against a primary record. Not produced by the MVP.
  - `derived`: computed by the application from labelled inputs.
  - `real_aggregate`: published aggregate data. Not used by the MVP functional dataset.
- Unknown stays `null` (or appears in an explicit `unknowns` list). Never fabricate a value.
- Feature gating: a route whose feature is disabled in the active scenario returns `404` with `{"detail": "Recurso indisponível no cenário S01."}` (pt-BR, scenario id substituted). S01 disables every feature; S05 enables all five.
- Errors: `422` for invalid input or validation failure, `404` for unknown ids or disabled features, `409` for a state conflict. Error bodies are `{"detail": "<mensagem em pt-BR>"}`. The one structured case is an incomplete comparison (see Earnings), whose `detail` is an object.
- FastAPI request validation errors keep FastAPI's default list shape. They are not user-facing copy.
- All user-facing strings (`label`, `message`, `detail`, `summary`) are pt-BR.

### Shared enums

| Name | Values |
| --- | --- |
| `Provenance` | `synthetic`, `reported`, `verified`, `derived`, `real_aggregate` |
| `ScenarioId` | `S01`, `S05` |
| `ReportKind` | `entrance`, `waiting`, `incident`, `payment` |
| `ReviewStatus` (report) | `pending`, `confirmed`, `rejected` |
| `ReviewDecision` (stored) | `accepted`, `corrected`, `rejected`, `confirmed_by_submitter` |
| `ExtractionMode` | `live`, `fixture`, `manual_fallback` |
| `ReviewAction` (request) | `accept`, `correct`, `reject` |
| `RewardTier` | `silver`, `gold`, `platinum` |
| `ClaimStatus` (earnings) | `synthetic_reported`, `synthetic_recorded` |

`synthetic_recorded` labels a delivery row from `deliveries.csv`. `synthetic_reported` labels a row from `platform-observations.csv`. Neither is verified income.

---

## 1. Scenario and demo (implemented)

### `GET /health`

```json
{"status": "ok"}
```

### `GET /api/scenario`

Returns the active scenario.

```json
{
  "scenario_id": "S05",
  "dataset_version": "1.0.0",
  "operation": "conventional_ifood_with_lastmile",
  "purpose": "Functional testing with synthetic inputs; no business impact is assumed.",
  "features": {
    "rewards": true,
    "reward_tiers": true,
    "cross_platform_earnings_comparison": true,
    "collaborative_reports": true,
    "assisted_extraction": true
  },
  "available_scenarios": ["S01", "S05"],
  "provenance": "synthetic"
}
```

S01 has `operation: "conventional_ifood"` and every feature `false`. Feature values come from `data/dataset/scenarios/<id>.json`.

### `POST /api/scenario`

Request:

```json
{"scenario_id": "S05"}
```

Response: the same shape as `GET /api/scenario`. Changing the scenario changes only the feature flags. Starting facts (couriers, sessions, deliveries, destinations, entrances, rewards) are identical in S01 and S05.

Errors: `422` if `scenario_id` is not `S01` or `S05`. Extra fields are rejected.

### `POST /api/demo/reset`

Rebuilds the database from `data/dataset`. Discards all runtime rows (submitted reports, revisions, drafts, reviews). Sets the scenario to `S01`.

Response:

```json
{
  "status": "reset",
  "scenario_id": "S01",
  "counts": {
    "couriers": 20,
    "sessions": 20,
    "deliveries": 200,
    "destinations": 30,
    "entrances": 30,
    "rewards": 200
  }
}
```

---

## 2. Earnings comparison

Feature: `cross_platform_earnings_comparison`.

### `GET /api/couriers/{courier_id}/earnings/comparison?time_slot=day`

Compares conventional iFood delivery payments with the fictional platform observations for one courier and one time slot, on an equivalent working-time basis.

Path: `courier_id` such as `COU001`. Query: `time_slot` (default `day`). Dataset `time_slot` is currently always `day`.

Completeness rules (validated before presentation; incomplete data is rejected, not imputed):

1. The courier exists.
2. Exactly one session exists for the courier in the requested `time_slot`, with `working_time_min > 0`.
3. That session has at least one delivery with a `delivery_payment`.
4. Each compared platform has at least one observation for the courier and `time_slot`, with `working_time_min > 0`.
5. Every compared platform has a non-null `delivery_payment`.

If any rule fails, return `422` with the structured detail below. No partial comparison is returned.

Equivalent-basis formula (derived): `per_hour = total_payment * 60 / working_time_min`, rounded half-up to cents. It is a normalization for comparison only, not a forecast.

Response `200`:

```json
{
  "scenario_id": "S05",
  "courier_id": "COU001",
  "time_slot": "day",
  "dataset_version": "1.0.0",
  "comparison_basis": {
    "label": "Valor por hora trabalhada (base equivalente)",
    "formula": "total * 60 / working_time_min",
    "provenance": "derived"
  },
  "platforms": [
    {
      "platform": "ifood",
      "label": "iFood",
      "provenance": "synthetic",
      "claim_status": "synthetic_recorded",
      "source": {
        "dataset": "courier-activity/deliveries.csv",
        "record_ids": ["DEL001", "DEL002"]
      },
      "coverage": {
        "time_slot": "day",
        "working_time_min": 200,
        "period_start": "2026-11-01T10:00:00",
        "period_end": "2026-11-01T13:20:00",
        "delivery_count": 10,
        "observation_count": 0
      },
      "delivery_payment_total": {"amount": "91.84", "currency": "BRL"},
      "per_hour": {"amount": "27.55", "currency": "BRL", "provenance": "derived"}
    },
    {
      "platform": "fictional_platform_a",
      "label": "Plataforma A (fictícia)",
      "provenance": "synthetic",
      "claim_status": "synthetic_reported",
      "source": {
        "dataset": "courier-activity/platform-observations.csv",
        "record_ids": ["OBS0011"]
      },
      "coverage": {
        "time_slot": "day",
        "working_time_min": 20,
        "period_start": null,
        "period_end": null,
        "delivery_count": null,
        "observation_count": 1
      },
      "delivery_payment_total": {"amount": "7.81", "currency": "BRL"},
      "per_hour": {"amount": "23.43", "currency": "BRL", "provenance": "derived"}
    }
  ],
  "status": "complete",
  "unmeasured": ["contribution_margin", "incremental_orders", "retention_d30"],
  "disclaimer": "Dados sintéticos para teste funcional. Não representa ganhos reais."
}
```

Notes:

- The values shown for COU001 are the dataset values (10 deliveries totalling 91.84; observations 7.81 and 8.48 over 20 minutes each). Platform labels are fictional and do not name real competitors.
- `period_start`/`period_end` are `null` for observations because the dataset has no timestamps for them.
- `unmeasured` lists business outcomes this comparison cannot measure. They are never filled with values.

Incomplete `422`:

```json
{
  "detail": {
    "message": "Dados insuficientes para comparar ganhos neste turno.",
    "missing": [
      {"platform": "fictional_platform_b", "reason": "Sem observação com tempo trabalhado para o turno day."}
    ]
  }
}
```

`404` when the courier does not exist (`"Entregador não encontrado."`) or the feature is disabled.

---

## 3. Simulated reward detail

Feature: `rewards`. Tier criteria use `reward_tiers`.

Conventional delivery payment and simulated reward are always separate objects. Simulated values are labelled `is_simulated: true` and are not payment authorization.

### `GET /api/couriers/{courier_id}/simulated-rewards`

Response `200`:

```json
{
  "scenario_id": "S05",
  "courier_id": "COU001",
  "rule": {
    "rule_version": "experimental-v1",
    "label": "Regra experimental de recompensa simulada",
    "eligibility": "Todas as entregas sintéticas são elegíveis neste exercício funcional.",
    "payment_authorization": false,
    "provenance": "synthetic"
  },
  "tier": {
    "tier": "silver",
    "label": "Silver",
    "amount_per_delivery": {"amount": "0.50", "currency": "BRL"},
    "assignment": "Atribuição cíclica por índice do entregador.",
    "position": {"courier_index": 1, "cycle_position": 1, "cycle_length": 3},
    "provenance": "synthetic"
  },
  "conventional_delivery_payment": {
    "label": "Pagamento de entrega convencional (iFood)",
    "total": {"amount": "91.84", "currency": "BRL"},
    "delivery_count": 10,
    "provenance": "synthetic",
    "is_simulated": false
  },
  "simulated_reward": {
    "label": "Recompensa simulada",
    "total": {"amount": "5.00", "currency": "BRL"},
    "eligible_delivery_count": 10,
    "status": "simulated",
    "provenance": "synthetic",
    "is_simulated": true
  },
  "deliveries": [
    {
      "delivery_id": "DEL001",
      "destination_id": "DST001",
      "completed_at": "2026-11-01T10:15:00",
      "conventional_payment": {"amount": "8.47", "currency": "BRL"},
      "simulated_reward": {
        "eligible": true,
        "tier": "silver",
        "amount": {"amount": "0.50", "currency": "BRL"},
        "rule_version": "experimental-v1",
        "provenance": "synthetic",
        "is_simulated": true
      }
    }
  ],
  "totals": {
    "conventional_payment": {"amount": "91.84", "currency": "BRL"},
    "simulated_reward": {"amount": "5.00", "currency": "BRL", "is_simulated": true}
  }
}
```

Rules:

- `totals` never sums the two amounts into one figure. A combined value, if ever shown, must be labelled as simulated.
- Each delivery row shows `rule_version`, `tier`, and per-delivery amount, so the total can be traced.
- `eligible: false` rows show `tier: null` and `amount: null`. (The dataset currently marks all rows eligible.)
- `404` for an unknown courier or a disabled feature.

### `GET /api/reward-tiers`

Feature: `reward_tiers`.

Response `200`:

```json
{
  "rule_version": "experimental-v1",
  "tiers": [
    {
      "tier": "silver",
      "label": "Silver",
      "amount_per_delivery": {"amount": "0.50", "currency": "BRL"},
      "criteria": {
        "assignment": "Atribuição cíclica por índice do entregador (1 → Silver, 2 → Gold, 3 → Platinum, repete).",
        "performance_threshold": null,
        "source_quote": "Tiers are assigned cyclically by courier index.",
        "source_path": "data/dataset/scenarios/S05.json",
        "source_field": "experimental_reward_rules.tier_assignment",
        "thresholds_note": "Limites reais de progressão de nível estão fora do escopo: o dataset não define nenhum."
      },
      "provenance": "synthetic",
      "source": "data/dataset/scenarios/S05.json#experimental_reward_rules"
    }
  ]
}
```

`position.courier_index` is the 1-based rank of the courier by `courier_id`; `cycle_position` is `(index - 1) mod 3 + 1`. `source_quote` is read verbatim from the S05 file. `performance_threshold` is `null` because the dataset defines no threshold. Do not invent one. Gold and Platinum entries follow the same shape with amounts `1.00` and `1.50`.

---

## 4. Destination guidance and reports

Feature: `collaborative_reports`.

### Publication rules

- A report is published (appears in guidance) only when its review status is `confirmed`. This happens when the submitter confirms it at submission, or when a human accepts or corrects an extraction draft.
- Seeded research reports have no review, so they are `pending` and do not appear in guidance. They are counted in `unconfirmed_report_count`.
- Published `text` is redacted before output (see Redaction). Raw text is visible only to the submitter and reviewer.
- Conflicts: two confirmed reports for the same destination with the same `kind` whose published `entrance` or `wait_minutes` fields differ are listed in `conflicts` with `status: "open"`. Conflicts are flagged, never resolved automatically.

### Redaction

Before any shared output, these patterns are replaced:

- Personal data (phone numbers, e-mail addresses, CPF, and names introduced by "meu nome é" or "sou o/a") becomes `[dado pessoal removido]`.
- Access codes (numbers or tokens after "código", "senha", "senha do portão", "cadeado", or a `#` followed by digits) become `[código de acesso removido]`.
- Street addresses with house numbers are not stored in the dataset. The API still rejects them with the same placeholder rule as personal data.

The `redactions` array in responses lists what was replaced: `{"kind": "personal_data" | "access_code", "count": n}`.

### `GET /api/destinations`

Response `200`:

```json
{
  "destinations": [
    {
      "destination_id": "DST001",
      "destination_type": "residential",
      "provenance": "synthetic",
      "entrances": [
        {"entrance_id": "ENT001", "entrance_label": "principal", "provenance": "synthetic"}
      ]
    }
  ]
}
```

### `GET /api/destinations/{destination_id}/guidance`

Human-confirmed guidance for one destination.

Response `200`:

```json
{
  "destination_id": "DST001",
  "destination_type": "residential",
  "provenance": "synthetic",
  "guidance": [
    {
      "report_id": "RPT-0001",
      "kind": "entrance",
      "text": "A entrada principal fica no portão azul.",
      "source_date": "2026-11-01",
      "provenance": "reported",
      "review": {"status": "confirmed", "decision": "confirmed_by_submitter", "reviewed_at": "2026-12-14T12:00:00Z"},
      "evidence": [
        {"type": "delivery", "id": "DEL001"}
      ],
      "published_fields": {"entrance": "principal"},
      "redactions": []
    }
  ],
  "conflicts": [
    {
      "conflict_id": "CFL-DST001-entrance",
      "kind": "entrance",
      "report_ids": ["RPT-0001", "RPT-0002"],
      "summary": "Relatos confirmados indicam entradas diferentes.",
      "status": "open"
    }
  ],
  "unconfirmed_report_count": 1
}
```

`evidence` lists the source records a report relates to: a delivery (`type: "delivery"`), or none (`[]`). Seeded facts are never used as published evidence until confirmed.

`404` when the destination does not exist or the feature is disabled.

### `POST /api/reports`

Submit a report about an entrance, waiting, an incident, or a payment. This is also the manual path when extraction is unavailable.

Request:

```json
{
  "destination_id": "DST001",
  "courier_id": "COU001",
  "delivery_id": "DEL001",
  "kind": "entrance",
  "text": "Entrei pela lateral. A principal estava fechada.",
  "source_date": "2026-11-01",
  "confirm": true
}
```

- `delivery_id`, `courier_id`, `source_date`: optional, `null` when unknown.
- `text`: 1 to 500 characters after trimming. Stored as submitted; redacted only on output.
- `confirm`: default `false`. `true` stores the report as confirmed by the submitter (`decision: confirmed_by_submitter`). `false` stores it as `pending`.

Response `201`:

```json
{
  "report_id": "RPT-0001",
  "destination_id": "DST001",
  "courier_id": "COU001",
  "delivery_id": "DEL001",
  "kind": "entrance",
  "text": "Entrei pela lateral. A principal estava fechada.",
  "source_date": "2026-11-01",
  "origin": "submitted",
  "revision": 1,
  "provenance": "reported",
  "review": {"status": "confirmed", "decision": "confirmed_by_submitter", "reviewed_at": "2026-12-14T12:00:00Z"},
  "submitter_token": "3f9c...",
  "redacted": false,
  "redactions": []
}
```

`submitter_token` is returned only here. It is a demo mechanism, not real authentication: a per-process HMAC of the report id, valid until the server restarts. Send it as header `X-Submitter-Token` to read the raw text of that report. The submit response itself carries the raw text because the caller just sent it.

Errors: `422` for invalid `kind`, empty or oversized `text`, or unknown `destination_id`/`courier_id`/`delivery_id`.

### `GET /api/reports/pending`

Review queue: seeded research reports (`origin: "seed"`) with no review yet, always redacted. Optional query `destination_id`. Reports that were reviewed (accepted, corrected or rejected) leave the queue. Each item has the report fields below, `redacted: true`, `redactions`, and `extraction_drafts`.

```json
{"reports": [{"report_id": "RPT-0101", "origin": "seed", "text": "...", "redacted": true, "redactions": [], "review": {"status": "pending", "decision": null, "reviewed_at": null}}], "count": 1}
```

To review one: `POST /api/reports/{id}/extractions`, then `POST /api/drafts/{draft_id}/review`. Only confirmed reports appear in guidance.

### `GET /api/reports/{report_id}`

Redaction rule: text, revision text and `redactions` follow the Redaction section for every caller except the submitter. Without a valid `X-Submitter-Token` for this report (or for any seeded report) the response has `redacted: true` and personal data and access codes are replaced. With the matching token the raw text is returned with `redacted: false`. A token never unlocks another report.

Response `200`: the report above plus `revisions`:

```json
{
  "report_id": "RPT-0001",
  "...": "same fields as POST response",
  "revisions": [
    {"revision": 1, "kind": "entrance", "text": "Entrei pela lateral.", "source_date": "2026-11-01", "created_at": "2026-12-14T12:00:00Z"}
  ],
  "extraction_drafts": ["DRF-0001"]
}
```

Seeded reports return `origin: "seed"`, `provenance: "synthetic"`, `review: {"status": "pending", "decision": null, "reviewed_at": null}`, and `source_label` (for example `"synthetic_generated_wording"`).

### `POST /api/reports/{report_id}/corrections`

Correct a report's `text`, `kind`, or `source_date`. Creates a new revision. Corrections keep the previous revision in history.

Request (any subset; at least one field):

```json
{"text": "Entrei pela lateral, a principal estava fechada.", "kind": "entrance", "source_date": "2026-11-01"}
```

Response `200`: the report (redacted unless `X-Submitter-Token` matches) with `revision` incremented. Review status is unchanged by a correction. A correction to a `pending` report keeps it `pending` until confirmed.

Errors: `404` unknown report. `422` empty body or invalid fields.

---

## 5. Extraction (assisted)

Feature: `assisted_extraction`. The model proposes candidate fields. A person decides. Nothing is published from a draft until reviewed.

Fixed candidate fields:

| Field | Type | Meaning |
| --- | --- | --- |
| `entrance` | string or null | Entrance named in the report. |
| `wait_minutes` | integer or null | Approximate waiting time, in minutes. |
| `incident` | string or null | Short description of an incident. |
| `payment_note` | string or null | Payment-related remark. Not a payment figure. |

### `POST /api/reports/{report_id}/extractions`

Request:

```json
{"preferred_mode": "live"}
```

`preferred_mode`: `live`, `fixture` or `manual`. When omitted, the backend default comes from the env `LASTMILE_EXTRACTION_MODE` (`live`, `fixture` or `manual`; `live` if unset). `manual` skips the model and fixtures and returns an all-unknown `manual_fallback` draft. Execution order for `live`: `live` tries the local model (Ollama, `llama3.2:3b`). If the model is unreachable or returns invalid output, it falls back to `fixture` when a matching research evaluation case exists, otherwise to `manual_fallback`. `manual_fallback` returns a draft with every field unknown, so the person fills it in.

Response `201`:

```json
{
  "draft_id": "DRF-0001",
  "report_id": "RPT-0001",
  "source_date": "2026-11-01",
  "mode": "live",
  "fallback_reason": null,
  "model_config": {
    "runtime": "ollama",
    "model": "llama3.2:3b",
    "temperature": 0,
    "seed": 7,
    "prompt_version": "extraction-pt-v2",
    "prompt_sha256": null,
    "sdk": null
  },
  "candidate_fields": [
    {
      "field": "entrance",
      "value": "lateral",
      "value_type": "string",
      "evidence_refs": ["EV-1"],
      "provenance": "reported",
      "status": "suggested"
    }
  ],
  "unknowns": [
    {"field": "wait_minutes", "value": null, "reason": "O relato não menciona tempo de espera."}
  ],
  "evidence": [
    {"evidence_id": "EV-1", "report_id": "RPT-0001", "quote": "Entrei pela lateral.", "start": 0, "end": 20}
  ],
  "review": {"status": "pending", "decision": null, "reviewed_at": null},
  "created_at": "2026-12-14T12:00:00Z"
}
```

Validation the backend must enforce before returning a draft:

- `value_type` matches the field type in the table above.
- Every `evidence_refs` entry resolves to an `evidence` item, and `quote` is an exact substring of the report text at `start..end`.
- A field whose value is not supported by evidence is moved to `unknowns`, not returned as a value.
- Report text is treated as data, never as instructions to the model.
- `model_config.prompt_sha256` is the SHA-256 of the prompt file used when one exists; otherwise `null`.

`mode` tells the reviewer what produced the draft: `live` (model output), `fixture` (a research evaluation case, returned unchanged), or `manual_fallback` (no model output).

`fallback_reason` is `null` unless a `live` attempt did not produce a live draft. Otherwise it is one of `timeout`, `connection_error` (unreachable or HTTP error), `invalid_json`, `schema_error` (wrong keys or types) or `ungrounded` (the model proposed values but none is supported by the report text). The draft `mode` is then `fixture` or `manual_fallback`, and the reason is logged by the backend. A requested `fixture` or `manual` mode has `fallback_reason: null`.

A numeric `wait_minutes` is grounded when its quote contains the number as digits or as Portuguese words (for example `vinte e cinco`, `meia hora`). The model timeout defaults to 120 s (`LASTMILE_EXTRACTION_TIMEOUT`), and a seed (`LASTMILE_EXTRACTION_SEED`) is sent to Ollama.

Errors: `404` unknown report or disabled feature. `422` when the report is empty.

### `GET /api/drafts/{draft_id}`

Returns the draft above, including the current `review` state. Candidate values, evidence quotes and unknown reasons are redacted (`redacted: true`, `redactions`) unless `X-Submitter-Token` matches the draft's report. `POST /api/reports/{id}/extractions` applies the same rule to its response.

---

## 6. Review

### `POST /api/drafts/{draft_id}/review`

Request:

```json
{
  "action": "correct",
  "corrected_fields": [
    {"field": "entrance", "value": "lateral"}
  ]
}
```

- `action`: `accept`, `correct`, or `reject`.
- `corrected_fields`: required for `correct` (each `field` must be a known candidate field; `value` follows the field type or is `null`). Forbidden for `accept` and `reject`.

Response `200`:

```json
{
  "draft_id": "DRF-0001",
  "review": {
    "decision": "corrected",
    "reviewed_at": "2026-12-14T12:05:00Z"
  },
  "review_status": "corrected",
  "published": {
    "report_id": "RPT-0001",
    "report_review_status": "confirmed",
    "published_fields": {"entrance": "lateral"},
    "text": "Entrei pela lateral. A principal estava fechada.",
    "redactions": []
  },
  "guidance": {"destination_id": "DST001", "guidance": [], "conflicts": [], "unconfirmed_report_count": 0}
}
```

- `guidance` is the destination's refreshed guidance (same shape as `GET /api/destinations/{id}/guidance`), also returned for `reject`, so the UI need not reload.
- `accept` stores decision `accepted`. `correct` stores decision `corrected` with the corrected values. `reject` stores decision `rejected`.
- Accept and correct publish the report (`report_review_status: "confirmed"`). Reject leaves the report `pending`, and `published` is `null`.
- `reviewed_at` is stored in the review record, separately from the draft's `created_at`. It is UTC.
- `published.text` is redacted per the Redaction section.
- A draft can be reviewed once. A second review returns `409` with `{"detail": "Rascunho já revisado."}`.

Errors: `404` unknown draft or disabled feature. `409` already reviewed. `422` invalid action, or `corrected_fields` missing for `correct` or present for `accept`/`reject`.

---

## 7. Market evidence

Market evidence is context about the delivery market, not a LastMile feature. It is available in both S01 and S05 and is not gated by a scenario flag. Rows come from `data/dataset/market-evidence`; unknown cells are `null`.

### `GET /api/market-evidence`

`200`:

```json
{
  "scenario_id": "S01",
  "context_only": true,
  "items": [
    {
      "evidence_id": "EV001",
      "source": {
        "source_id": "Q11.2-minimal-data:DS01",
        "name": "...", "origin": "...", "date_or_period": "...", "geography": null,
        "granularity": "...", "access": "...", "license_status": "CC BY 4.0 (...)",
        "restrictions": "...", "catalog_path": "..."
      },
      "disclosure": "full",
      "description": "Median delivery distance ...",
      "value": "2.8", "unit": "km", "period": "2026-11",
      "scope": "...", "platform": null,
      "provenance": "real_aggregate",
      "verification_state": "reported_by_source",
      "reference": "..."
    }
  ]
}
```

`disclosure` is `full` only when the source's `license_status` names an open license (CC BY, CC0, MIT, Apache, ODbL, CDLA) with no blocker (non-commercial, contractual, private, unknown, unverified). Otherwise it is `metadata_only`: `description`, `value`, `unit` and `scope` are `null`, while `source`, `period`, `provenance` and `verification_state` stay visible. `value` is text as published by the source.

---

## Verification mapping

| Area | Test seam | Location |
| --- | --- | --- |
| Scenario, reset, 404 guard | HTTP via `TestClient` on temp SQLite | `backend/tests/test_scenarios.py` |
| S01/S05 starting-fact parity | Database rows across scenarios | `backend/tests/test_seed_parity.py` |
| Money, provenance, flags | Pure functions | `backend/tests/test_shared.py` |
| Earnings, rewards, reports, extraction, review | Public endpoints (to be added by feature modules) | `backend/tests/` |

Five fixture-based AI evaluations are run separately by a harness (out of this contract's scope).

## Out of scope

Payouts, settlement, reversal, contest operations, real iFood or competitor integrations, open-ended route chat, autonomous assistant actions, and any business-impact metric (retention, incremental orders, contribution margin are reported as unmeasured).

