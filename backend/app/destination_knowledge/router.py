"""HTTP routes for destination guidance, reports, draft review.

Report and guidance routes need the ``collaborative_reports`` feature. Draft
detail and review need ``assisted_extraction``. The extraction package owns
``POST /api/reports/{id}/extractions`` in its own router.
"""

from __future__ import annotations

import sqlite3
from typing import Literal, NoReturn

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from pydantic import BaseModel, ConfigDict

from app import db
from app.destination_knowledge import service
from app.destination_knowledge.extraction import (
    EmptyReportError,
    ExtractionService,
    FixtureStore,
    InvalidModeError,
)
from app.destination_knowledge.schemas import (
    DraftReviewRequest,
    ReportCorrectionRequest,
    ReportSubmitRequest,
)
from app.shared.guards import require_feature

router = APIRouter(tags=["destination-knowledge"])

_REPORTS = [Depends(require_feature("collaborative_reports"))]
_EXTRACTION = [Depends(require_feature("assisted_extraction"))]


class ExtractionRequest(BaseModel):
    """Body of ``POST /api/reports/{id}/extractions``."""

    model_config = ConfigDict(extra="forbid")

    preferred_mode: Literal["live", "fixture", "manual"] | None = None


def _raise(exc: service.KnowledgeError) -> NoReturn:
    raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc


@router.get("/destinations", dependencies=_REPORTS)
def list_destinations(
    connection: sqlite3.Connection = Depends(db.get_connection),
) -> dict:
    """List destinations and their entrances."""
    return {"destinations": service.list_destinations(connection)}


@router.get("/destinations/{destination_id}/guidance", dependencies=_REPORTS)
def destination_guidance(
    destination_id: str,
    connection: sqlite3.Connection = Depends(db.get_connection),
) -> dict:
    """Return confirmed, redacted guidance and open conflicts for a destination."""
    try:
        return service.destination_guidance(connection, destination_id)
    except service.KnowledgeError as exc:
        _raise(exc)


@router.post("/reports", status_code=201, dependencies=_REPORTS)
def submit_report(
    body: ReportSubmitRequest,
    connection: sqlite3.Connection = Depends(db.get_connection),
) -> dict:
    """Submit a report about an entrance, waiting, incident or payment."""
    try:
        return service.submit_report(
            connection,
            destination_id=body.destination_id,
            courier_id=body.courier_id,
            delivery_id=body.delivery_id,
            kind=body.kind,
            text=body.text,
            source_date=body.source_date,
            confirm=body.confirm,
        )
    except service.KnowledgeError as exc:
        _raise(exc)


@router.get("/reports/pending", dependencies=_REPORTS)
def pending_reports(
    destination_id: str | None = None,
    connection: sqlite3.Connection = Depends(db.get_connection),
) -> dict:
    """List seeded research reports awaiting review (redacted)."""
    return service.pending_reports(connection, destination_id)


@router.get("/reports/{report_id}", dependencies=_REPORTS)
def get_report(
    report_id: str,
    connection: sqlite3.Connection = Depends(db.get_connection),
    token: str | None = Header(default=None, alias="X-Submitter-Token"),
) -> dict:
    """Return one report. Raw text only with the submitter token; else redacted."""
    try:
        return service.get_report(connection, report_id, token)
    except service.KnowledgeError as exc:
        _raise(exc)


@router.post("/reports/{report_id}/corrections", dependencies=_REPORTS)
def correct_report(
    report_id: str,
    body: ReportCorrectionRequest,
    connection: sqlite3.Connection = Depends(db.get_connection),
    token: str | None = Header(default=None, alias="X-Submitter-Token"),
) -> dict:
    """Correct a report's text, kind or source date. Creates a new revision."""
    try:
        return service.correct_report(
            connection,
            report_id,
            text=body.text,
            kind=body.kind,
            source_date=body.source_date,
            token=token,
        )
    except service.KnowledgeError as exc:
        _raise(exc)


@router.post(
    "/reports/{report_id}/extractions",
    status_code=201,
    dependencies=_EXTRACTION,
)
def extract_report(
    report_id: str,
    body: ExtractionRequest,
    request: Request,
    connection: sqlite3.Connection = Depends(db.get_connection),
    token: str | None = Header(default=None, alias="X-Submitter-Token"),
) -> dict:
    """Propose candidate fields for a report and store the draft for human review.

    Live mode tries the local model and falls back to a research fixture or a
    manual draft. Fixture mode skips the model. Nothing is published here.
    """
    row = connection.execute(
        "SELECT text, source_date FROM reports WHERE report_id = ?", (report_id,)
    ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Relato não encontrado.")
    extraction = ExtractionService(FixtureStore(request.app.state.dataset_dir))
    try:
        draft = extraction.extract(
            draft_id="PENDING",
            report_id=report_id,
            text=row["text"],
            source_date=row["source_date"],
            created_at=db.utc_now(),
            preferred_mode=body.preferred_mode,
        )
    except (EmptyReportError, InvalidModeError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    try:
        stored = service.store_draft(
            connection,
            report_id=report_id,
            mode=draft["mode"],
            model_config=draft["model_config"],
            candidate_fields=draft["candidate_fields"],
            unknowns=draft["unknowns"],
            evidence=draft["evidence"],
        )
        return service.draft_view(connection, stored, token)
    except service.KnowledgeError as exc:
        _raise(exc)


@router.get("/drafts/{draft_id}", dependencies=_EXTRACTION)
def get_draft(
    draft_id: str,
    connection: sqlite3.Connection = Depends(db.get_connection),
    token: str | None = Header(default=None, alias="X-Submitter-Token"),
) -> dict:
    """Return an extraction draft (redacted unless the submitter token matches)."""
    try:
        return service.draft_view(
            connection, service.get_draft(connection, draft_id), token
        )
    except service.KnowledgeError as exc:
        _raise(exc)


@router.post("/drafts/{draft_id}/review", dependencies=_EXTRACTION)
def review_draft(
    draft_id: str,
    body: DraftReviewRequest,
    connection: sqlite3.Connection = Depends(db.get_connection),
) -> dict:
    """Accept, correct or reject a draft. A draft can be reviewed once."""
    corrected = (
        None
        if body.corrected_fields is None
        else [item.model_dump() for item in body.corrected_fields]
    )
    try:
        return service.review_draft(
            connection,
            draft_id,
            action=body.action,
            corrected_fields=corrected,
        )
    except service.KnowledgeError as exc:
        _raise(exc)
