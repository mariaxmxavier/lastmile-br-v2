"""Runtime configuration read from environment variables.

Every value has a local-development default so the app starts with no setup:

- ``LASTMILE_DB``: SQLite file path. Default ``backend/lastmile.db``.
- ``LASTMILE_DATASET_DIR``: vendored research dataset. Default ``data/dataset``.
- ``LASTMILE_FRONTEND_ORIGIN``: CORS origin for the Next.js app. Default ``http://localhost:3000``.
- ``LASTMILE_PORT``: port used by ``uvicorn`` when started via ``app.main``. Default ``8000``.
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
BACKEND_ROOT = Path(__file__).resolve().parents[1]

DEFAULT_DB_PATH = BACKEND_ROOT / "lastmile.db"
DEFAULT_DATASET_DIR = REPO_ROOT / "data" / "dataset"
DEFAULT_FRONTEND_ORIGIN = "http://localhost:3000"
DEFAULT_PORT = 8000


@dataclass(frozen=True)
class Settings:
    """Resolved settings for one process."""

    db_path: Path
    dataset_dir: Path
    frontend_origin: str
    port: int


def load_settings() -> Settings:
    """Read settings from the environment, applying defaults."""
    db_value = os.environ.get("LASTMILE_DB")
    dataset_value = os.environ.get("LASTMILE_DATASET_DIR")
    port_value = os.environ.get("LASTMILE_PORT")
    return Settings(
        db_path=Path(db_value) if db_value else DEFAULT_DB_PATH,
        dataset_dir=Path(dataset_value) if dataset_value else DEFAULT_DATASET_DIR,
        frontend_origin=os.environ.get(
            "LASTMILE_FRONTEND_ORIGIN", DEFAULT_FRONTEND_ORIGIN
        ),
        port=int(port_value) if port_value else DEFAULT_PORT,
    )
