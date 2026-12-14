"""SQLite persistence: schema, seed loader from the research dataset, and reset.

One SQLite file holds every feature module's tables. The seed loader reads the
vendored research dataset in ``data/dataset`` and keeps provenance on each row.
``reset()`` deletes the file and rebuilds it from the dataset, so the result is
identical every time.

Money is stored as integer cents (``*_cents`` columns). Timestamps are ISO 8601
local wall-clock text, as in the dataset.
"""

from __future__ import annotations

import csv
import json
import sqlite3
from collections.abc import Iterator
from datetime import UTC, datetime
from pathlib import Path

from fastapi import Request

from app.config import DEFAULT_DATASET_DIR
from app.shared.flags import DEFAULT_SCENARIO_ID, SCENARIO_IDS
from app.shared.money import parse_brl, to_cents
from app.shared.provenance import Provenance, parse_provenance

SCHEMA_VERSION = 1

SCHEMA = """
CREATE TABLE couriers (
    courier_id TEXT PRIMARY KEY,
    provenance TEXT NOT NULL CHECK (provenance IN ('synthetic','reported','verified','derived','real_aggregate'))
);

CREATE TABLE sessions (
    session_id TEXT PRIMARY KEY,
    courier_id TEXT NOT NULL REFERENCES couriers(courier_id),
    started_at TEXT NOT NULL,
    ended_at TEXT NOT NULL,
    working_time_min INTEGER NOT NULL CHECK (working_time_min >= 0),
    time_slot TEXT NOT NULL,
    provenance TEXT NOT NULL,
    CHECK (started_at <= ended_at)
);

CREATE TABLE destinations (
    destination_id TEXT PRIMARY KEY,
    destination_type TEXT NOT NULL CHECK (destination_type IN ('residential','commercial','mixed')),
    provenance TEXT NOT NULL
);

CREATE TABLE entrances (
    entrance_id TEXT PRIMARY KEY,
    destination_id TEXT NOT NULL REFERENCES destinations(destination_id),
    entrance_label TEXT NOT NULL,
    provenance TEXT NOT NULL
);

CREATE TABLE deliveries (
    delivery_id TEXT PRIMARY KEY,
    courier_id TEXT NOT NULL REFERENCES couriers(courier_id),
    session_id TEXT NOT NULL REFERENCES sessions(session_id),
    destination_id TEXT NOT NULL REFERENCES destinations(destination_id),
    platform TEXT NOT NULL,
    started_at TEXT NOT NULL,
    completed_at TEXT NOT NULL,
    delivery_payment_cents INTEGER NOT NULL CHECK (delivery_payment_cents >= 0),
    provenance TEXT NOT NULL,
    CHECK (started_at <= completed_at)
);

CREATE TABLE rewards (
    delivery_id TEXT PRIMARY KEY REFERENCES deliveries(delivery_id),
    rule_version TEXT NOT NULL,
    eligible INTEGER NOT NULL CHECK (eligible IN (0, 1)),
    reward_tier TEXT NOT NULL CHECK (reward_tier IN ('silver','gold','platinum')),
    reward_per_delivery_cents INTEGER NOT NULL CHECK (reward_per_delivery_cents >= 0),
    provenance TEXT NOT NULL
);

CREATE TABLE platform_observations (
    observation_id TEXT PRIMARY KEY,
    courier_id TEXT NOT NULL REFERENCES couriers(courier_id),
    platform TEXT NOT NULL,
    delivery_payment_cents INTEGER NOT NULL CHECK (delivery_payment_cents >= 0),
    time_slot TEXT NOT NULL,
    working_time_min INTEGER NOT NULL CHECK (working_time_min >= 0),
    claim_status TEXT NOT NULL,
    provenance TEXT NOT NULL
);

CREATE TABLE report_facts (
    fact_id TEXT PRIMARY KEY,
    delivery_id TEXT NOT NULL REFERENCES deliveries(delivery_id),
    courier_id TEXT NOT NULL REFERENCES couriers(courier_id),
    destination_id TEXT NOT NULL REFERENCES destinations(destination_id),
    case_type TEXT NOT NULL,
    claim TEXT NOT NULL,
    verification_status TEXT NOT NULL,
    contradiction_intentional INTEGER NOT NULL CHECK (contradiction_intentional IN (0, 1)),
    seed INTEGER NOT NULL,
    provenance TEXT NOT NULL
);

-- Seeded research reports and user-submitted reports share this table.
-- origin = 'seed' or 'submitted'. Publication state lives in report_reviews.
CREATE TABLE reports (
    report_id TEXT PRIMARY KEY,
    origin TEXT NOT NULL CHECK (origin IN ('seed','submitted')),
    destination_id TEXT NOT NULL REFERENCES destinations(destination_id),
    delivery_id TEXT REFERENCES deliveries(delivery_id),
    courier_id TEXT REFERENCES couriers(courier_id),
    kind TEXT CHECK (kind IN ('entrance','waiting','incident','payment')),
    text TEXT NOT NULL,
    language TEXT NOT NULL,
    source_date TEXT,
    fact_ids_json TEXT NOT NULL DEFAULT '[]',
    model_id TEXT,
    prompt_version TEXT,
    prompt_sha256 TEXT,
    source_label TEXT,
    verification_status TEXT NOT NULL,
    provenance TEXT NOT NULL,
    revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1)
);

-- Snapshot of each revision of a report. Written on creation and on every correction.
CREATE TABLE report_revisions (
    report_id TEXT NOT NULL REFERENCES reports(report_id),
    revision INTEGER NOT NULL CHECK (revision >= 1),
    kind TEXT,
    text TEXT NOT NULL,
    source_date TEXT,
    created_at TEXT NOT NULL,
    PRIMARY KEY (report_id, revision)
);

CREATE TABLE report_drafts (
    draft_id TEXT PRIMARY KEY,
    report_id TEXT NOT NULL REFERENCES reports(report_id),
    source_date TEXT,
    mode TEXT NOT NULL CHECK (mode IN ('live','fixture','manual_fallback')),
    model_config_json TEXT NOT NULL,
    candidate_fields_json TEXT NOT NULL,
    unknowns_json TEXT NOT NULL,
    created_at TEXT NOT NULL
);

-- Human review decisions. Stored separately from drafts; reviewed_at is the review timestamp.
CREATE TABLE report_reviews (
    review_id INTEGER PRIMARY KEY AUTOINCREMENT,
    report_id TEXT NOT NULL REFERENCES reports(report_id),
    draft_id TEXT REFERENCES report_drafts(draft_id),
    decision TEXT NOT NULL CHECK (decision IN ('accepted','corrected','rejected','confirmed_by_submitter')),
    corrected_fields_json TEXT,
    reviewed_at TEXT NOT NULL
);

-- Market context (not a LastMile feature). Free-text access/license/restrictions kept as in the dataset.
CREATE TABLE market_sources (
    source_id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    origin TEXT,
    date_or_period TEXT,
    geography TEXT,
    granularity TEXT,
    access TEXT,
    license_status TEXT,
    restrictions TEXT,
    catalog_path TEXT
);

CREATE TABLE market_evidence (
    evidence_id TEXT PRIMARY KEY,
    source_id TEXT NOT NULL REFERENCES market_sources(source_id),
    description TEXT NOT NULL,
    value TEXT,
    unit TEXT,
    period TEXT,
    scope TEXT,
    platform TEXT,
    provenance TEXT NOT NULL,
    verification_state TEXT NOT NULL,
    reference TEXT
);

CREATE TABLE scenario_state (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    scenario_id TEXT NOT NULL CHECK (scenario_id IN ('S01','S05')),
    updated_at TEXT NOT NULL
);
"""

TABLES: tuple[str, ...] = (
    "couriers",
    "sessions",
    "destinations",
    "entrances",
    "deliveries",
    "rewards",
    "platform_observations",
    "report_facts",
    "reports",
    "report_revisions",
    "report_drafts",
    "report_reviews",
    "market_sources",
    "market_evidence",
    "scenario_state",
)

# Expected counts from data/dataset/manifest.json, checked after loading.
MANIFEST_COUNTS: dict[str, str] = {
    "couriers": "couriers",
    "sessions": "sessions",
    "deliveries": "deliveries",
    "rewards": "rewards",
    "destinations": "destinations",
    "entrances": "entrances",
    "platform_observations": "platform_observations",
    "report_facts": "report_facts",
    "reports": "reports",
}


def utc_now() -> str:
    """Return the current UTC time as ISO 8601 text with a ``Z`` suffix."""
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def connect(db_path: Path) -> sqlite3.Connection:
    """Open a SQLite connection with foreign keys enforced and dict-like rows."""
    connection = sqlite3.connect(str(db_path), check_same_thread=False)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def _read_csv(path: Path) -> list[dict[str, str]]:
    with path.open(encoding="utf-8", newline="") as handle:
        return list(csv.DictReader(handle))


def _read_jsonl(path: Path) -> list[dict]:
    with path.open(encoding="utf-8") as handle:
        return [json.loads(line) for line in handle if line.strip()]


def _provenance(raw: str) -> str:
    """Map a dataset provenance label to the stored enum value."""
    return parse_provenance(raw).value


def _report_provenance(raw: str) -> str:
    """Map generated-wording labels such as ``synthetic_generated_wording``."""
    if raw.startswith("synthetic"):
        return Provenance.SYNTHETIC.value
    return _provenance(raw)


def create_schema(connection: sqlite3.Connection) -> None:
    """Create every table. Raises ``sqlite3.OperationalError`` if they already exist."""
    connection.executescript(SCHEMA)
    connection.execute(
        "INSERT INTO scenario_state (id, scenario_id, updated_at) VALUES (1, ?, ?)",
        (DEFAULT_SCENARIO_ID, utc_now()),
    )
    connection.commit()


def load_dataset(connection: sqlite3.Connection, dataset_dir: Path) -> None:
    """Load the research dataset into an empty schema, keeping provenance per row.

    Raises:
        ValueError: if a row is invalid or a count differs from ``manifest.json``.
    """
    root = Path(dataset_dir)
    manifest = json.loads((root / "manifest.json").read_text(encoding="utf-8"))

    couriers = _read_csv(root / "courier-activity" / "couriers.csv")
    connection.executemany(
        "INSERT INTO couriers (courier_id, provenance) VALUES (?, ?)",
        [(r["courier_id"], _provenance(r["provenance"])) for r in couriers],
    )

    sessions = _read_csv(root / "courier-activity" / "sessions.csv")
    connection.executemany(
        "INSERT INTO sessions (session_id, courier_id, started_at, ended_at, working_time_min, "
        "time_slot, provenance) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
            (
                r["session_id"],
                r["courier_id"],
                r["started_at"],
                r["ended_at"],
                int(r["working_time"]),
                r["time_slot"],
                _provenance(r["provenance"]),
            )
            for r in sessions
        ],
    )

    destinations = _read_csv(root / "destination-knowledge" / "destinations.csv")
    connection.executemany(
        "INSERT INTO destinations (destination_id, destination_type, provenance) VALUES (?, ?, ?)",
        [
            (r["destination_id"], r["destination_type"], _provenance(r["provenance"]))
            for r in destinations
        ],
    )

    entrances = _read_csv(root / "destination-knowledge" / "entrances.csv")
    connection.executemany(
        "INSERT INTO entrances (entrance_id, destination_id, entrance_label, provenance) "
        "VALUES (?, ?, ?, ?)",
        [
            (
                r["entrance_id"],
                r["destination_id"],
                r["entrance_label"],
                _provenance(r["provenance"]),
            )
            for r in entrances
        ],
    )

    deliveries = _read_csv(root / "courier-activity" / "deliveries.csv")
    connection.executemany(
        "INSERT INTO deliveries (delivery_id, courier_id, session_id, destination_id, platform, "
        "started_at, completed_at, delivery_payment_cents, provenance) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [
            (
                r["delivery_id"],
                r["courier_id"],
                r["session_id"],
                r["destination_id"],
                r["platform"],
                r["started_at"],
                r["completed_at"],
                to_cents(parse_brl(r["delivery_payment"])),
                _provenance(r["provenance"]),
            )
            for r in deliveries
        ],
    )

    rewards = _read_csv(root / "courier-activity" / "rewards.csv")
    connection.executemany(
        "INSERT INTO rewards (delivery_id, rule_version, eligible, reward_tier, "
        "reward_per_delivery_cents, provenance) VALUES (?, ?, ?, ?, ?, ?)",
        [
            (
                r["delivery_id"],
                r["rule_version"],
                1 if r["eligible"].strip().lower() == "true" else 0,
                r["reward_tier"],
                to_cents(parse_brl(r["reward_per_delivery"])),
                _provenance(r["provenance"]),
            )
            for r in rewards
        ],
    )

    observations = _read_csv(root / "courier-activity" / "platform-observations.csv")
    connection.executemany(
        "INSERT INTO platform_observations (observation_id, courier_id, platform, "
        "delivery_payment_cents, time_slot, working_time_min, claim_status, provenance) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        [
            (
                r["observation_id"],
                r["courier_id"],
                r["platform"],
                to_cents(parse_brl(r["delivery_payment"])),
                r["time_slot"],
                int(r["working_time"]),
                r["claim_status"],
                _provenance(r["provenance"]),
            )
            for r in observations
        ],
    )

    facts = _read_jsonl(root / "courier-reports" / "facts.jsonl")
    connection.executemany(
        "INSERT INTO report_facts (fact_id, delivery_id, courier_id, destination_id, case_type, "
        "claim, verification_status, contradiction_intentional, seed, provenance) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [
            (
                f["fact_id"],
                f["episode_id"],
                f["courier_id"],
                f["destination_id"],
                f["case_type"],
                f["claim"],
                f["verification_status"],
                1 if f["contradiction_intentional"] else 0,
                int(f["seed"]),
                Provenance.SYNTHETIC.value,
            )
            for f in facts
        ],
    )

    deliveries_by_id = {r["delivery_id"]: r for r in deliveries}
    reports = _read_jsonl(root / "courier-reports" / "reports.jsonl")
    connection.executemany(
        "INSERT INTO reports (report_id, origin, destination_id, delivery_id, courier_id, "
        "kind, text, language, source_date, fact_ids_json, model_id, prompt_version, "
        "prompt_sha256, source_label, verification_status, provenance, revision) "
        "VALUES (?, 'seed', ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)",
        [
            (
                report["report_id"],
                deliveries_by_id[report["episode_id"]]["destination_id"],
                report["episode_id"],
                deliveries_by_id[report["episode_id"]]["courier_id"],
                report["text"],
                report["language"],
                deliveries_by_id[report["episode_id"]]["started_at"][:10],
                json.dumps(report["fact_ids"], ensure_ascii=False),
                report["model_id"],
                report["prompt_version"],
                report["prompt_sha256"],
                report["provenance"],
                report["verification_status"],
                _report_provenance(report["provenance"]),
            )
            for report in reports
        ],
    )
    _load_market_evidence(connection, root / "market-evidence")
    _check_counts(connection, manifest)
    connection.commit()


def _load_market_evidence(connection: sqlite3.Connection, folder: Path) -> None:
    """Load market sources and evidence verbatim; empty cells stay NULL (unknown)."""

    def cell(value: str | None) -> str | None:
        return value if value not in (None, "") else None

    sources = _read_csv(folder / "sources.csv")
    connection.executemany(
        "INSERT INTO market_sources (source_id, name, origin, date_or_period, geography, "
        "granularity, access, license_status, restrictions, catalog_path) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [
            (
                r["source_id"], r["name"], cell(r["origin"]), cell(r["date_or_period"]),
                cell(r["geography"]), cell(r["granularity"]), cell(r["access"]),
                cell(r["license_status"]), cell(r["restrictions"]), cell(r["catalog_path"]),
            )
            for r in sources
        ],
    )
    evidence = _read_csv(folder / "evidence.csv")
    connection.executemany(
        "INSERT INTO market_evidence (evidence_id, source_id, description, value, unit, "
        "period, scope, platform, provenance, verification_state, reference) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [
            (
                r["evidence_id"], r["source_id"], r["description"], cell(r["value"]),
                cell(r["unit"]), cell(r["period"]), cell(r["scope"]), cell(r["platform"]),
                _provenance(r["provenance"]), r["verification_state"], cell(r["reference"]),
            )
            for r in evidence
        ],
    )


def _check_counts(connection: sqlite3.Connection, manifest: dict) -> None:
    """Raise ``ValueError`` if loaded row counts differ from the manifest."""
    expected = manifest["counts"]
    for table, manifest_key in MANIFEST_COUNTS.items():
        if manifest_key not in expected:
            continue
        actual = connection.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]
        if actual != expected[manifest_key]:
            raise ValueError(
                f"Contagem divergente em {table}: {actual} carregadas, "
                f"{expected[manifest_key]} esperadas pelo manifesto"
            )


def set_scenario(connection: sqlite3.Connection, scenario_id: str) -> None:
    """Store the active scenario id in the single ``scenario_state`` row."""
    if scenario_id not in SCENARIO_IDS:
        raise ValueError(f"Cenário desconhecido: {scenario_id}")
    connection.execute(
        "UPDATE scenario_state SET scenario_id = ?, updated_at = ? WHERE id = 1",
        (scenario_id, utc_now()),
    )
    connection.commit()


def get_scenario(connection: sqlite3.Connection) -> str:
    """Return the active scenario id."""
    row = connection.execute(
        "SELECT scenario_id FROM scenario_state WHERE id = 1"
    ).fetchone()
    if row is None:
        raise RuntimeError("scenario_state vazio; banco não foi inicializado")
    return row["scenario_id"]


def reset(db_path: Path, dataset_dir: Path = DEFAULT_DATASET_DIR) -> None:
    """Rebuild the database file from the dataset, discarding all runtime state.

    The scenario returns to the default (S01). Repeated calls produce identical data.
    """
    db_path = Path(db_path)
    db_path.parent.mkdir(parents=True, exist_ok=True)
    if db_path.exists():
        db_path.unlink()
    connection = connect(db_path)
    try:
        create_schema(connection)
        load_dataset(connection, Path(dataset_dir))
    finally:
        connection.close()


def ensure_database(db_path: Path, dataset_dir: Path = DEFAULT_DATASET_DIR) -> None:
    """Build the database if it is missing or has no schema yet."""
    db_path = Path(db_path)
    if db_path.exists():
        connection = connect(db_path)
        try:
            found = connection.execute(
                "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'scenario_state'"
            ).fetchone()
        finally:
            connection.close()
        if found is not None:
            return
    reset(db_path, dataset_dir)


def get_connection(request: Request) -> Iterator[sqlite3.Connection]:
    """FastAPI dependency: one connection per request, using the app's configured path."""
    connection = connect(request.app.state.db_path)
    try:
        yield connection
    finally:
        connection.close()
