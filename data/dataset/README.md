# LastMile functional dataset

Version 1.0.0. The five logical groups are market evidence, courier activity, destination knowledge, courier reports, and AI evaluation. Scenario configurations and manifest are supporting files. All activity, destinations, entrances, rewards and report facts are synthetic; they are not observations or forecasts. S01 and S05 use the same initial population. The seven core variables are `platform`, `delivery_payment`, `time_slot`, `working_time`, `courier_report`, `reward_tier`, and `reward_per_delivery`; other columns support identity, provenance and linking. Counts and generation seed are in `manifest.json`.

## Shared conventions

CSV files are UTF-8 with headers; identifiers and enum values are strings, monetary fields are decimal BRL, durations are integer minutes, and timestamps are ISO 8601 local synthetic wall time without a timezone. Blank means unknown or not applicable, never zero. Identifiers are unique within their entity and references must resolve. Provenance `synthetic` means invented test data, `real_aggregate` means published aggregate; `reported_by_source` is a source claim, not independent verification. Sources record research-time access and license descriptions, which are not permissions to redistribute. No raw third-party records are copied.

## Market evidence

`sources.csv`: `source_id` unique (catalog directory + local ID), `name`, `origin` original URL when available, `date_or_period`, `geography`, `granularity`, `access`, `license_status`, `restrictions`, `catalog_path` research reference. Blank metadata was absent from that catalog and is unknown, not a license grant. Separate entries across catalogs intentionally retain their local identifiers, including repeated sources. Q03–Q07, waiting-time, Q11, Q11.1 and both Q11.2 dataset catalogs are inventoried; Q08 has no dataset catalog and its research references remain in `docs/last30days/briefs/Q08-existing-solutions/report.md`. The catalogs themselves retain detailed limitations and original references. Some permissions, including Delivery Center, iFood portal, Cebrap and UserSim, are unresolved, and some sources are restricted or unavailable; consult each row and original catalog before use. No source records are redistributed.

`evidence.csv`: `evidence_id` unique, `source_id` foreign key, `description`, numeric `value`, `unit`, `period`, `scope`, `platform`, `provenance`, `verification_state`, `reference`. Only attributable aggregate evidence is included; an unspecified platform stays blank. EV001 is a reported national median for independent delivery operations and cannot be attributed to an app or an individual courier.

## Courier activity

`couriers.csv`: unique `courier_id`, `provenance` (`synthetic`). No personal data.

`sessions.csv`: unique `session_id`, existing `courier_id`, `started_at`, `ended_at`, `working_time` (minutes; elapsed session duration), `time_slot` (`day`), `provenance`. Each courier has one 200-minute session, starting at 10:00 on 2026-11-01 plus `(courier index - 1) mod 7` days.

`deliveries.csv`: unique `delivery_id`, existing `courier_id`, `session_id`, `destination_id`, `platform` (`ifood`), `started_at`, `completed_at`, `delivery_payment` (synthetic BRL), `provenance`. Each courier has 10 sequential 15-minute deliveries, starting at 20-minute intervals within the session. Destination cycles through the 30 IDs in delivery ID order. Payments are integer cents sampled uniformly from 800 through 1200 using Python `random.seed(20261214)` and one `randint(800, 1200)` per delivery in courier then delivery order. These values are invented and do not represent actual remuneration.

`rewards.csv`: one row per `delivery_id`, `rule_version` (`experimental-v1`), `eligible` (`true` or `false`), `reward_tier` (`silver`, `gold`, `platinum`), `reward_per_delivery` (BRL), `provenance`. For this functional exercise every delivery is eligible. Courier IDs 1 onward cycle through silver, gold and platinum, with respective amounts 0.50, 1.00 and 1.50. These synthetic rules are not payment authorization and are not applied as observed outcomes.

## Destination knowledge

`destinations.csv`: unique `destination_id`, `destination_type` (`residential`, `commercial`, `mixed`, cycling by ID), `provenance`. `entrances.csv`: unique `entrance_id`, existing `destination_id`, `entrance_label` (`principal`), `provenance`. Each fictional destination has one entrance. Neither file contains addresses, access codes or permissions.

## Validation contract

Check unique IDs; existing foreign keys; session ownership of each delivery; start <= end and delivery timestamps within the session; nonnegative payments and rewards; eligibility and amount per rule; source references; and a blank platform for unattributed aggregates. Synthetic records are separate from evidence. Check expected counts against the manifest. These invented distributions are chosen for functional coverage, not inferred from external research.

Initial structured-data check: 172 source references, 1 evidence row, 20 couriers, 200 deliveries, 20 sessions, 200 rewards, 30 destinations and 30 entrances. Uniqueness, foreign keys, delivery chronology and ownership, amounts, tier rules, seed-reproduced payments and aggregate platform attribution passed. Temporary duplicate delivery and missing courier rows were rejected. These checks do not establish AI evaluation or human approval.

## Synthetic platform comparison observations

`courier-activity/platform-observations.csv` provides 40 invented reported observations for functional comparison: `observation_id` is unique, `courier_id` refers to a synthetic courier, `platform` is `fictional_platform_a` or `fictional_platform_b`, `delivery_payment` is synthetic BRL, `time_slot` is `day`, `working_time` is 20 minutes, `claim_status` is `synthetic_reported`, and `provenance` is `synthetic`. These platform labels do not identify real competitors, and the amounts are invented rather than observed or inferred. They are separate supporting claims, not additional deliveries or verified income. Each courier has one observation for each fictional platform. The deterministic amount in cents is `750 + ((courier_index * 31 + platform_index * 67) % 401)`, with platform indexes 0 and 1 respectively. Comparison of these test records cannot establish relative real-world earnings.

`schemas.json` contains machine-readable Table Schema-style column, type, null, enum, primary-key and foreign-key definitions for the structured CSVs, and JSON Schema definitions for each report fact, report, evaluation case and scenario. Apply each JSONL schema to each individual line. The standard-library validator implements the schema keywords used here: type, required, properties, additionalProperties, const, enum, items, minLength, pattern, minimum, minItems, uniqueItems and minProperties. It is not a general JSON Schema implementation. Cross-record links, split separation, reward rules and chronology use explicit checks. This validates file contracts; it does not establish report correctness or evaluation success.

## Deterministic validation

Run from the repository root with the existing Python interpreter:

```powershell
python scripts/validate_dataset.py
python -m unittest tests/test_dataset_validation.py -v
```

The validator reads `schemas.json` and `manifest.json`, checks CSV headers, required values, types, enums, primary and foreign keys, JSON/JSONL schema constraints, declared counts, delivery/session chronology and ownership, experimental reward consistency, report-to-fact-to-delivery links and exact claim preservation, S01/S05 initial input parity, pending golden review status, held-out split isolation, and common personal/contact data patterns in report files. It uses only the Python standard library. These checks catch known formats and invariants; they are not a general privacy detector, model quality evaluation, or human approval.
