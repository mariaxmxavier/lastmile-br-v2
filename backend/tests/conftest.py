"""Shared pytest fixtures: a temporary SQLite database seeded from the research dataset."""

from __future__ import annotations

from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import db
from app.config import DEFAULT_DATASET_DIR
from app.main import create_app


@pytest.fixture
def dataset_dir() -> Path:
    """Path to the vendored research dataset (read-only)."""
    return DEFAULT_DATASET_DIR


@pytest.fixture
def db_path(tmp_path: Path, dataset_dir: Path) -> Path:
    """A fresh SQLite file seeded from the dataset, in a per-test temp directory."""
    path = tmp_path / "lastmile-test.db"
    db.reset(path, dataset_dir)
    return path


@pytest.fixture
def client(db_path: Path, dataset_dir: Path) -> Iterator[TestClient]:
    """TestClient for the app wired to the temporary database."""
    app = create_app(
        db_path=db_path, dataset_dir=dataset_dir, frontend_origin="http://testserver"
    )
    with TestClient(app) as test_client:
        yield test_client
