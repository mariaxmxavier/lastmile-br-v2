"""FastAPI application factory and entry point.

Run locally from ``backend/``::

    uv run --python 3.13 uvicorn app.main:app --port 8000

or ``uv run --python 3.13 python -m app.main`` to use ``LASTMILE_PORT``.
"""

from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import db
from app.config import load_settings
from app.destination_knowledge.router import router as destination_knowledge_router
from app.earnings.router import router as earnings_router
from app.market_evidence.router import router as market_evidence_router
from app.rewards.router import router as rewards_router
from app.scenarios.router import router as scenarios_router


def create_app(
    db_path: Path | None = None,
    dataset_dir: Path | None = None,
    frontend_origin: str | None = None,
) -> FastAPI:
    """Build the application. Arguments override environment settings (used by tests)."""
    settings = load_settings()
    resolved_db = Path(db_path) if db_path is not None else settings.db_path
    resolved_dataset = (
        Path(dataset_dir) if dataset_dir is not None else settings.dataset_dir
    )
    origin = (
        frontend_origin if frontend_origin is not None else settings.frontend_origin
    )

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        db.ensure_database(app.state.db_path, app.state.dataset_dir)
        yield

    app = FastAPI(
        title="LastMile BR V2 API",
        version="0.1.0",
        lifespan=lifespan,
    )
    app.state.db_path = resolved_db
    app.state.dataset_dir = resolved_dataset
    app.state.frontend_origin = origin

    app.add_middleware(
        CORSMiddleware,
        allow_origins=[origin],
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=["*"],
    )

    @app.get("/health", tags=["health"])
    def health() -> dict[str, str]:
        return {"status": "ok"}

    app.include_router(scenarios_router, prefix="/api")
    app.include_router(earnings_router, prefix="/api")
    app.include_router(rewards_router, prefix="/api")
    app.include_router(destination_knowledge_router, prefix="/api")
    app.include_router(market_evidence_router, prefix="/api")
    return app


app = create_app()


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("app.main:app", host="127.0.0.1", port=load_settings().port)
