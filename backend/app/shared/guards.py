"""FastAPI dependency that gates a route on a scenario feature flag.

Lives in ``app.shared`` so every feature module can use it without importing
another module's internals. Features disabled in the active scenario return
HTTP 404 with a pt-BR message, as required by the V2 contract.
"""

from __future__ import annotations

import sqlite3
from collections.abc import Callable

from fastapi import Depends, HTTPException, Request

from app import db
from app.shared.flags import feature_enabled


def require_feature(feature: str) -> Callable[..., None]:
    """Return a dependency that raises 404 when ``feature`` is off in the active scenario.

    Args:
        feature: Feature flag key, such as ``rewards``.

    Returns:
        A FastAPI dependency callable.
    """

    def dependency(
        request: Request,
        connection: sqlite3.Connection = Depends(db.get_connection),
    ) -> None:
        scenario_id = db.get_scenario(connection)
        if not feature_enabled(scenario_id, feature, request.app.state.dataset_dir):
            raise HTTPException(
                status_code=404,
                detail=f"Recurso indisponível no cenário {scenario_id}.",
            )

    return dependency
