"""Destination knowledge rules and persistence: guidance, reports, drafts and review.

Public entry points for other modules:

- ``store_draft``: the extraction package stores a draft here. Unsupported values
  are moved to unknowns before the draft is saved.
- ``KnowledgeError``: raised for not-found and state conflicts, with an HTTP status.

Storage notes. ``report_drafts.candidate_fields_json`` holds the envelope
``{"candidate_fields": [...], "evidence": [...]}``. Review decisions live in
``report_reviews``. A report is ``confirmed`` when a review decision is accepted,
corrected or confirmed by the submitter.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import secrets
import sqlite3
from collections import Counter
from collections.abc import Iterable, Mapping
from typing import Any

from app import db
from app.destination_knowledge import drafts as draft_rules
from app.destination_knowledge.guidance import find_conflicts
from app.destination_knowledge.redaction import (
    redact_fields,
    redact_text,
    redaction_summary,
)

CONFIRMING_DECISIONS: tuple[str, ...] = (
    "accepted",
    "corrected",
    "confirmed_by_submitter",
)
DRAFT_MODES: tuple[str, ...] = ("live", "fixture", "manual_fallback")
DRAFT_DECISIONS: dict[str, str] = {
    "accept": "accepted",
    "correct": "corrected",
    "reject": "rejected",
}


# Demo mechanism, not real authentication: a per-process secret signs the report
# id and creation time. The token returned at submit time unlocks raw text for
# that report only. Restarting the server invalidates every token.
_TOKEN_SECRET = secrets.token_bytes(32)
_DRAFT_TEXT_KEYS = ("value", "quote", "reason", "text")


class KnowledgeError(Exception):
    """A domain error with the HTTP status and pt-BR message to return."""

    def __init__(self, status_code: int, detail: str) -> None:
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail


def _next_id(
    connection: sqlite3.Connection, table: str, column: str, prefix: str
) -> str:
    rows = connection.execute(
        f"SELECT {column} FROM {table} WHERE {column} LIKE ?", (f"{prefix}%",)
    ).fetchall()
    highest = 0
    for row in rows:
        suffix = row[0][len(prefix) :]
        if suffix.isdigit():
            highest = max(highest, int(suffix))
    return f"{prefix}{highest + 1:04d}"


def _exists(
    connection: sqlite3.Connection, table: str, column: str, value: str
) -> bool:
    row = connection.execute(
        f"SELECT 1 FROM {table} WHERE {column} = ?", (value,)
    ).fetchone()
    return row is not None


def _fetch_report(connection: sqlite3.Connection, report_id: str) -> sqlite3.Row:
    row = connection.execute(
        "SELECT * FROM reports WHERE report_id = ?", (report_id,)
    ).fetchone()
    if row is None:
        raise KnowledgeError(404, "Relato não encontrado.")
    return row


def _fetch_draft(connection: sqlite3.Connection, draft_id: str) -> sqlite3.Row:
    row = connection.execute(
        "SELECT * FROM report_drafts WHERE draft_id = ?", (draft_id,)
    ).fetchone()
    if row is None:
        raise KnowledgeError(404, "Rascunho não encontrado.")
    return row


def _published_from_review(
    connection: sqlite3.Connection, review: sqlite3.Row
) -> dict[str, Any]:
    candidates: list[dict[str, Any]] = []
    if review["draft_id"]:
        draft = connection.execute(
            "SELECT candidate_fields_json FROM report_drafts WHERE draft_id = ?",
            (review["draft_id"],),
        ).fetchone()
        candidates = json.loads(draft["candidate_fields_json"])["candidate_fields"]
    corrections = (
        json.loads(review["corrected_fields_json"])
        if review["corrected_fields_json"]
        else None
    )
    return draft_rules.published_fields(candidates, corrections)


def _review_state(connection: sqlite3.Connection, report_id: str) -> dict[str, Any]:
    """Return the report's review state, including the raw published values."""
    reviews = connection.execute(
        "SELECT * FROM report_reviews WHERE report_id = ? ORDER BY review_id",
        (report_id,),
    ).fetchall()
    confirming = [r for r in reviews if r["decision"] in CONFIRMING_DECISIONS]
    if confirming:
        last = confirming[-1]
        return {
            "status": "confirmed",
            "decision": last["decision"],
            "reviewed_at": last["reviewed_at"],
            "published_fields": _published_from_review(connection, last),
        }
    if reviews:
        last = reviews[-1]
        return {
            "status": "pending",
            "decision": last["decision"],
            "reviewed_at": last["reviewed_at"],
            "published_fields": {},
        }
    return {
        "status": "pending",
        "decision": None,
        "reviewed_at": None,
        "published_fields": {},
    }


def _public_review(state: Mapping[str, Any]) -> dict[str, Any]:
    return {
        "status": state["status"],
        "decision": state["decision"],
        "reviewed_at": state["reviewed_at"],
    }


def submitter_token(connection: sqlite3.Connection, report_id: str) -> str:
    """Return the demo submitter token for a submitted report."""
    created = connection.execute(
        "SELECT created_at FROM report_revisions WHERE report_id = ? "
        "ORDER BY revision LIMIT 1",
        (report_id,),
    ).fetchone()
    message = f"{report_id}|{created['created_at'] if created else ''}".encode()
    return hmac.new(_TOKEN_SECRET, message, hashlib.sha256).hexdigest()[:32]


def is_submitter(
    connection: sqlite3.Connection, report_id: str, token: str | None
) -> bool:
    """True when ``token`` is the submitter token of a submitted (non-seed) report."""
    if not token:
        return False
    row = connection.execute(
        "SELECT origin FROM reports WHERE report_id = ?", (report_id,)
    ).fetchone()
    if row is None or row["origin"] != "submitted":
        return False
    return hmac.compare_digest(token, submitter_token(connection, report_id))


def _report_payload(
    connection: sqlite3.Connection,
    row: sqlite3.Row,
    *,
    detail: bool = False,
    raw: bool = False,
) -> dict[str, Any]:
    counts: Counter[str] = Counter()

    def view(value: str | None) -> str | None:
        if raw or value is None:
            return value
        return redact_text(value, counts)

    payload: dict[str, Any] = {
        "report_id": row["report_id"],
        "origin": row["origin"],
        "destination_id": row["destination_id"],
        "courier_id": row["courier_id"],
        "delivery_id": row["delivery_id"],
        "kind": row["kind"],
        "text": view(row["text"]),
        "source_date": row["source_date"],
        "revision": row["revision"],
        "provenance": row["provenance"],
        "review": _public_review(_review_state(connection, row["report_id"])),
    }
    if row["origin"] == "seed":
        payload["source_label"] = row["source_label"]
    if detail:
        payload["revisions"] = [
            {
                "revision": rev["revision"],
                "kind": rev["kind"],
                "text": view(rev["text"]),
                "source_date": rev["source_date"],
                "created_at": rev["created_at"],
            }
            for rev in connection.execute(
                "SELECT * FROM report_revisions WHERE report_id = ? ORDER BY revision",
                (row["report_id"],),
            ).fetchall()
        ]
        payload["extraction_drafts"] = [
            rec["draft_id"]
            for rec in connection.execute(
                "SELECT draft_id FROM report_drafts WHERE report_id = ? ORDER BY draft_id",
                (row["report_id"],),
            ).fetchall()
        ]
    payload["redacted"] = not raw
    payload["redactions"] = [] if raw else redaction_summary(counts)
    return payload


def _evidence(row: sqlite3.Row) -> list[dict[str, str]]:
    if row["delivery_id"]:
        return [{"type": "delivery", "id": row["delivery_id"]}]
    return []


def list_destinations(connection: sqlite3.Connection) -> list[dict[str, Any]]:
    """Return every destination with its entrances."""
    destinations = connection.execute(
        "SELECT * FROM destinations ORDER BY destination_id"
    ).fetchall()
    result = []
    for dest in destinations:
        entrances = connection.execute(
            "SELECT * FROM entrances WHERE destination_id = ? ORDER BY entrance_id",
            (dest["destination_id"],),
        ).fetchall()
        result.append(
            {
                "destination_id": dest["destination_id"],
                "destination_type": dest["destination_type"],
                "provenance": dest["provenance"],
                "entrances": [
                    {
                        "entrance_id": e["entrance_id"],
                        "entrance_label": e["entrance_label"],
                        "provenance": e["provenance"],
                    }
                    for e in entrances
                ],
            }
        )
    return result


def destination_guidance(
    connection: sqlite3.Connection, destination_id: str
) -> dict[str, Any]:
    """Return confirmed, redacted guidance and open conflicts for one destination.

    Raises:
        KnowledgeError: 404 when the destination does not exist.
    """
    dest = connection.execute(
        "SELECT * FROM destinations WHERE destination_id = ?", (destination_id,)
    ).fetchone()
    if dest is None:
        raise KnowledgeError(404, "Destino não encontrado.")

    guidance: list[dict[str, Any]] = []
    published: list[dict[str, Any]] = []
    unconfirmed = 0
    rows = connection.execute(
        "SELECT * FROM reports WHERE destination_id = ? ORDER BY report_id",
        (destination_id,),
    ).fetchall()
    for row in rows:
        state = _review_state(connection, row["report_id"])
        if state["status"] != "confirmed":
            unconfirmed += 1
            continue
        counts: Counter[str] = Counter()
        guidance.append(
            {
                "report_id": row["report_id"],
                "kind": row["kind"],
                "text": redact_text(row["text"], counts),
                "source_date": row["source_date"],
                "provenance": "reported",
                "review": _public_review(state),
                "evidence": _evidence(row),
                "published_fields": redact_fields(state["published_fields"], counts),
                "redactions": redaction_summary(counts),
            }
        )
        published.append(
            {
                "report_id": row["report_id"],
                "kind": row["kind"],
                "fields": state["published_fields"],
            }
        )

    return {
        "destination_id": destination_id,
        "destination_type": dest["destination_type"],
        "provenance": dest["provenance"],
        "guidance": guidance,
        "conflicts": find_conflicts(destination_id, published),
        "unconfirmed_report_count": unconfirmed,
    }


def submit_report(
    connection: sqlite3.Connection,
    *,
    destination_id: str,
    courier_id: str | None,
    delivery_id: str | None,
    kind: str,
    text: str,
    source_date: str | None,
    confirm: bool,
) -> dict[str, Any]:
    """Store a courier-submitted report. ``confirm=True`` publishes it at once.

    Raises:
        KnowledgeError: 422 when a referenced destination, courier or delivery is unknown.
    """
    if not _exists(connection, "destinations", "destination_id", destination_id):
        raise KnowledgeError(422, "Destino não encontrado.")
    if courier_id is not None and not _exists(
        connection, "couriers", "courier_id", courier_id
    ):
        raise KnowledgeError(422, "Entregador não encontrado.")
    if delivery_id is not None and not _exists(
        connection, "deliveries", "delivery_id", delivery_id
    ):
        raise KnowledgeError(422, "Entrega não encontrada.")

    report_id = _next_id(connection, "reports", "report_id", "RPT-")
    now = db.utc_now()
    connection.execute(
        "INSERT INTO reports (report_id, origin, destination_id, delivery_id, courier_id, "
        "kind, text, language, source_date, fact_ids_json, verification_status, provenance, "
        "revision) VALUES (?, 'submitted', ?, ?, ?, ?, ?, 'pt-BR', ?, '[]', "
        "'unverified_report', 'reported', 1)",
        (report_id, destination_id, delivery_id, courier_id, kind, text, source_date),
    )
    connection.execute(
        "INSERT INTO report_revisions (report_id, revision, kind, text, source_date, created_at) "
        "VALUES (?, 1, ?, ?, ?, ?)",
        (report_id, kind, text, source_date, now),
    )
    if confirm:
        connection.execute(
            "INSERT INTO report_reviews (report_id, draft_id, decision, corrected_fields_json, "
            "reviewed_at) VALUES (?, NULL, 'confirmed_by_submitter', NULL, ?)",
            (report_id, now),
        )
    connection.commit()
    payload = _report_payload(
        connection, _fetch_report(connection, report_id), raw=True
    )
    payload["submitter_token"] = submitter_token(connection, report_id)
    return payload


def get_report(
    connection: sqlite3.Connection, report_id: str, token: str | None = None
) -> dict[str, Any]:
    """Return one report with revisions and draft ids.

    Raw text is returned only when ``token`` is the submitter token of this
    report. Every other caller gets redacted text.

    Raises:
        KnowledgeError: 404 when the report does not exist.
    """
    row = _fetch_report(connection, report_id)
    return _report_payload(
        connection, row, detail=True, raw=is_submitter(connection, report_id, token)
    )


def pending_reports(
    connection: sqlite3.Connection, destination_id: str | None = None
) -> dict[str, Any]:
    """Return the review queue: seeded research reports with no review yet, redacted."""
    rows = connection.execute(
        "SELECT * FROM reports WHERE origin = 'seed' "
        "AND (? IS NULL OR destination_id = ?) ORDER BY report_id",
        (destination_id, destination_id),
    ).fetchall()
    items = []
    for row in rows:
        reviewed = connection.execute(
            "SELECT 1 FROM report_reviews WHERE report_id = ?", (row["report_id"],)
        ).fetchone()
        if reviewed:
            continue
        item = _report_payload(connection, row, detail=True)
        item.pop("revisions", None)
        items.append(item)
    return {"reports": items, "count": len(items)}


def redact_draft(draft: dict[str, Any]) -> dict[str, Any]:
    """Return a copy of a draft with personal data and access codes removed."""
    counts: Counter[str] = Counter()

    def walk(node: Any) -> Any:
        if isinstance(node, dict):
            return {
                k: (
                    redact_text(v, counts)
                    if k in _DRAFT_TEXT_KEYS and isinstance(v, str)
                    else walk(v)
                )
                for k, v in node.items()
            }
        if isinstance(node, list):
            return [walk(v) for v in node]
        return node

    result = walk(draft)
    result["redacted"] = True
    result["redactions"] = redaction_summary(counts)
    return result


def draft_view(
    connection: sqlite3.Connection, draft: dict[str, Any], token: str | None
) -> dict[str, Any]:
    """Raw draft for the report's submitter, redacted draft for everyone else."""
    if is_submitter(connection, draft["report_id"], token):
        return {**draft, "redacted": False, "redactions": []}
    return redact_draft(draft)


def correct_report(
    connection: sqlite3.Connection,
    report_id: str,
    *,
    text: str | None = None,
    kind: str | None = None,
    source_date: str | None = None,
    token: str | None = None,
) -> dict[str, Any]:
    """Apply a correction and store a new revision. Review status is unchanged.

    Raises:
        KnowledgeError: 404 when the report does not exist.
    """
    row = _fetch_report(connection, report_id)
    now = db.utc_now()
    current = row["revision"]
    has_snapshot = connection.execute(
        "SELECT 1 FROM report_revisions WHERE report_id = ? AND revision = ?",
        (report_id, current),
    ).fetchone()
    if has_snapshot is None:
        # Seeded reports have no revision rows; keep the original as revision 1.
        connection.execute(
            "INSERT INTO report_revisions (report_id, revision, kind, text, source_date, created_at) "
            "VALUES (?, ?, ?, ?, ?, ?)",
            (report_id, current, row["kind"], row["text"], row["source_date"], now),
        )
    new_revision = current + 1
    new_kind = kind if kind is not None else row["kind"]
    new_text = text if text is not None else row["text"]
    new_date = source_date if source_date is not None else row["source_date"]
    connection.execute(
        "UPDATE reports SET kind = ?, text = ?, source_date = ?, revision = ? WHERE report_id = ?",
        (new_kind, new_text, new_date, new_revision, report_id),
    )
    connection.execute(
        "INSERT INTO report_revisions (report_id, revision, kind, text, source_date, created_at) "
        "VALUES (?, ?, ?, ?, ?, ?)",
        (report_id, new_revision, new_kind, new_text, new_date, now),
    )
    connection.commit()
    return _report_payload(
        connection,
        _fetch_report(connection, report_id),
        detail=True,
        raw=is_submitter(connection, report_id, token),
    )


def store_draft(
    connection: sqlite3.Connection,
    *,
    report_id: str,
    mode: str,
    model_config: Mapping[str, Any],
    candidate_fields: Iterable[Mapping[str, Any]] | None = None,
    unknowns: Iterable[Mapping[str, Any]] | None = None,
    evidence: Iterable[Mapping[str, Any]] | None = None,
) -> dict[str, Any]:
    """Validate and store an extraction draft. Called by the extraction package.

    Candidates without resolvable evidence, or with a wrong type, are stored as
    unknowns. Every field of the fixed table appears once. Nothing is published
    here; a person must review the draft.

    Args:
        connection: Open database connection.
        report_id: Report the draft belongs to.
        mode: ``live``, ``fixture`` or ``manual_fallback``.
        model_config: Runtime, model, temperature and prompt identity.
        candidate_fields: Proposed fields from the model or fixture.
        unknowns: Optional explicit unknowns with reasons.
        evidence: Evidence items whose quotes must match the report text.

    Returns:
        The stored draft, as ``get_draft`` returns it.

    Raises:
        KnowledgeError: 404 when the report does not exist.
        ValueError: when ``mode`` is not a known draft mode.
    """
    if mode not in DRAFT_MODES:
        raise ValueError(f"Modo de extração desconhecido: {mode}")
    row = _fetch_report(connection, report_id)
    clean = draft_rules.sanitize_draft(
        row["text"], report_id, candidate_fields, unknowns, evidence
    )
    draft_id = _next_id(connection, "report_drafts", "draft_id", "DRF-")
    connection.execute(
        "INSERT INTO report_drafts (draft_id, report_id, source_date, mode, model_config_json, "
        "candidate_fields_json, unknowns_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        (
            draft_id,
            report_id,
            row["source_date"],
            mode,
            json.dumps(dict(model_config), ensure_ascii=False),
            json.dumps(
                {
                    "candidate_fields": clean["candidate_fields"],
                    "evidence": clean["evidence"],
                },
                ensure_ascii=False,
            ),
            json.dumps(clean["unknowns"], ensure_ascii=False),
            db.utc_now(),
        ),
    )
    connection.commit()
    return get_draft(connection, draft_id)


def get_draft(connection: sqlite3.Connection, draft_id: str) -> dict[str, Any]:
    """Return a draft with its current review state (raw values, for the reviewer).

    Raises:
        KnowledgeError: 404 when the draft does not exist.
    """
    row = _fetch_draft(connection, draft_id)
    review = connection.execute(
        "SELECT decision, reviewed_at FROM report_reviews WHERE draft_id = ? "
        "ORDER BY review_id DESC LIMIT 1",
        (draft_id,),
    ).fetchone()
    if review is None:
        review_state = {"status": "pending", "decision": None, "reviewed_at": None}
    else:
        review_state = {
            "status": "reviewed",
            "decision": review["decision"],
            "reviewed_at": review["reviewed_at"],
        }
    envelope = json.loads(row["candidate_fields_json"])
    return {
        "draft_id": row["draft_id"],
        "report_id": row["report_id"],
        "source_date": row["source_date"],
        "mode": row["mode"],
        "model_config": json.loads(row["model_config_json"]),
        "candidate_fields": envelope["candidate_fields"],
        "unknowns": json.loads(row["unknowns_json"]),
        "evidence": envelope["evidence"],
        "review": review_state,
        "created_at": row["created_at"],
    }


def review_draft(
    connection: sqlite3.Connection,
    draft_id: str,
    *,
    action: str,
    corrected_fields: list[Mapping[str, Any]] | None,
) -> dict[str, Any]:
    """Record a human decision on a draft. A draft can be reviewed once.

    Accept and correct publish the report (status ``confirmed``). Reject leaves
    the report pending and returns ``published: null``.

    Raises:
        KnowledgeError: 404 unknown draft; 409 already reviewed; 422 invalid input.
    """
    row = _fetch_draft(connection, draft_id)
    if action == "correct":
        if not corrected_fields:
            raise KnowledgeError(
                422, "Informe os campos corrigidos para a ação correct."
            )
        try:
            corrections: list[dict[str, Any]] | None = draft_rules.validate_corrections(
                corrected_fields
            )
        except ValueError as exc:
            raise KnowledgeError(422, str(exc)) from exc
    else:
        if corrected_fields is not None:
            raise KnowledgeError(422, "Campos corrigidos não são aceitos nesta ação.")
        corrections = None

    already = connection.execute(
        "SELECT 1 FROM report_reviews WHERE draft_id = ?", (draft_id,)
    ).fetchone()
    if already is not None:
        raise KnowledgeError(409, "Rascunho já revisado.")

    decision = DRAFT_DECISIONS[action]
    reviewed_at = db.utc_now()
    connection.execute(
        "INSERT INTO report_reviews (report_id, draft_id, decision, corrected_fields_json, "
        "reviewed_at) VALUES (?, ?, ?, ?, ?)",
        (
            row["report_id"],
            draft_id,
            decision,
            (
                json.dumps(corrections, ensure_ascii=False)
                if corrections is not None
                else None
            ),
            reviewed_at,
        ),
    )
    connection.commit()

    published = None
    if decision != "rejected":
        candidates = json.loads(row["candidate_fields_json"])["candidate_fields"]
        fields = draft_rules.published_fields(candidates, corrections)
        report = _fetch_report(connection, row["report_id"])
        counts: Counter[str] = Counter()
        published = {
            "report_id": row["report_id"],
            "report_review_status": "confirmed",
            "published_fields": redact_fields(fields, counts),
            "text": redact_text(report["text"], counts),
            "redactions": redaction_summary(counts),
        }
    report = _fetch_report(connection, row["report_id"])
    return {
        "draft_id": draft_id,
        "review": {"decision": decision, "reviewed_at": reviewed_at},
        "review_status": decision,
        "published": published,
        "guidance": destination_guidance(connection, report["destination_id"]),
    }
