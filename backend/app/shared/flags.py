"""Feature flags read from the research scenario definitions.

The flags are not stored in code. They come from ``data/dataset/scenarios/<id>.json``
under the ``features`` key, so S01 and S05 behaviour matches the research dataset.
"""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

from app.config import DEFAULT_DATASET_DIR

SCENARIO_IDS: tuple[str, ...] = ("S01", "S05")
DEFAULT_SCENARIO_ID = "S01"

FEATURE_KEYS: tuple[str, ...] = (
    "rewards",
    "reward_tiers",
    "cross_platform_earnings_comparison",
    "collaborative_reports",
    "assisted_extraction",
)


def scenario_path(scenario_id: str, dataset_dir: Path = DEFAULT_DATASET_DIR) -> Path:
    """Return the path of a scenario JSON file.

    Raises:
        ValueError: if the scenario id is unknown.
    """
    if scenario_id not in SCENARIO_IDS:
        raise ValueError(f"Cenário desconhecido: {scenario_id}")
    return Path(dataset_dir) / "scenarios" / f"{scenario_id}.json"


@lru_cache(maxsize=None)
def load_scenario(scenario_id: str, dataset_dir: Path = DEFAULT_DATASET_DIR) -> dict:
    """Load and return the scenario definition as a dict (cached per file)."""
    with scenario_path(scenario_id, Path(dataset_dir)).open(encoding="utf-8") as handle:
        definition = json.load(handle)
    if definition.get("scenario_id") != scenario_id:
        raise ValueError(f"Arquivo de cenário inconsistente para {scenario_id}")
    return definition


def feature_flags(
    scenario_id: str, dataset_dir: Path = DEFAULT_DATASET_DIR
) -> dict[str, bool]:
    """Return every known feature flag for a scenario as ``{name: enabled}``."""
    features = load_scenario(scenario_id, Path(dataset_dir))["features"]
    return {key: bool(features.get(key, False)) for key in FEATURE_KEYS}


def feature_enabled(
    scenario_id: str, feature: str, dataset_dir: Path = DEFAULT_DATASET_DIR
) -> bool:
    """Return whether one feature is enabled in a scenario.

    Raises:
        KeyError: if the feature name is not a known flag.
    """
    if feature not in FEATURE_KEYS:
        raise KeyError(feature)
    return feature_flags(scenario_id, dataset_dir)[feature]
