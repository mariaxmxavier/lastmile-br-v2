"""Architecture rules enforced by static import analysis.

Feature modules are isolated: each may depend only on ``app.shared`` and
``app.db`` (plus its own package). Domain code is framework-free.
"""

from __future__ import annotations

import ast
from pathlib import Path

import pytest

APP_ROOT = Path(__file__).resolve().parents[1] / "app"

FEATURE_MODULES = ("earnings", "rewards", "destination_knowledge", "scenarios", "market_evidence")
ALLOWED_CROSS_IMPORTS = frozenset({"shared", "db"})

# Pure rule modules: no FastAPI, no SQL, no HTTP.
DOMAIN_FILES = (
    "earnings/domain.py",
    "rewards/rules.py",
    "destination_knowledge/drafts.py",
    "destination_knowledge/guidance.py",
    "destination_knowledge/redaction.py",
    "destination_knowledge/extraction/drafts.py",
    "destination_knowledge/extraction/validation.py",
    "destination_knowledge/extraction/schema.py",
    "destination_knowledge/extraction/prompt.py",
    "destination_knowledge/extraction/errors.py",
    "destination_knowledge/extraction/config.py",
    "market_evidence/domain.py",
    "shared/money.py",
    "shared/provenance.py",
    "shared/flags.py",
)


def _python_files(package: str) -> list[Path]:
    root = APP_ROOT / package
    return sorted(
        path for path in root.rglob("*.py") if "__pycache__" not in path.parts
    )


def _imported_modules(path: Path) -> list[str]:
    """Return every absolute module name imported by a file, with ``from app import x`` expanded."""
    tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
    modules: list[str] = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            modules.extend(alias.name for alias in node.names)
        elif isinstance(node, ast.ImportFrom) and node.level == 0 and node.module:
            if node.module == "app":
                modules.extend(f"app.{alias.name}" for alias in node.names)
            else:
                modules.append(node.module)
    return modules


def _app_package(module: str) -> str | None:
    """Return the ``app`` sub-package a dotted module name refers to, if any."""
    parts = module.split(".")
    if len(parts) >= 2 and parts[0] == "app":
        return parts[1]
    return None


@pytest.mark.parametrize("feature", FEATURE_MODULES)
def test_feature_module_imports_only_shared_and_db(feature: str) -> None:
    violations: list[str] = []
    for path in _python_files(feature):
        for module in _imported_modules(path):
            package = _app_package(module)
            if package is None or package == feature:
                continue
            if package not in ALLOWED_CROSS_IMPORTS:
                violations.append(f"{path.relative_to(APP_ROOT)} imports {module}")
    assert not violations, "Importação proibida entre módulos:\n" + "\n".join(
        violations
    )


@pytest.mark.parametrize("feature", FEATURE_MODULES)
def test_feature_module_is_not_imported_by_another_feature(feature: str) -> None:
    other_features = [name for name in FEATURE_MODULES if name != feature]
    violations: list[str] = []
    for other in other_features:
        for path in _python_files(other):
            for module in _imported_modules(path):
                if _app_package(module) == feature:
                    violations.append(f"{path.relative_to(APP_ROOT)} imports {module}")
    assert (
        not violations
    ), "Internals de módulo importados por outro módulo:\n" + "\n".join(violations)


@pytest.mark.parametrize("relative", DOMAIN_FILES)
def test_domain_code_does_not_import_fastapi(relative: str) -> None:
    path = APP_ROOT / relative
    assert path.exists(), f"Arquivo de domínio ausente: {relative}"
    forbidden = [
        module
        for module in _imported_modules(path)
        if module.split(".")[0] in {"fastapi", "starlette"}
    ]
    assert not forbidden, f"{relative} importa framework web: {forbidden}"


def test_domain_files_are_listed_and_exist() -> None:
    # Guards against the list above silently drifting from the tree.
    missing = [name for name in DOMAIN_FILES if not (APP_ROOT / name).exists()]
    assert missing == []


def test_shared_package_is_framework_free_except_guards() -> None:
    """Only ``shared/guards.py`` is a FastAPI dependency; everything else stays framework-free."""
    offenders = []
    for path in _python_files("shared"):
        if path.name == "guards.py":
            continue
        for module in _imported_modules(path):
            if module.split(".")[0] in {"fastapi", "starlette", "pydantic"}:
                offenders.append(f"{path.relative_to(APP_ROOT)} imports {module}")
    assert not offenders, "\n".join(offenders)
