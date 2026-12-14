"""Compatibility re-export. The guard now lives in ``app.shared.guards``."""

from app.shared.guards import require_feature

__all__ = ["require_feature"]
