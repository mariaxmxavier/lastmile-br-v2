"""Export the FastAPI OpenAPI schema to docs/api/openapi.json.

Usage: uv run --python 3.13 python scripts/export_openapi.py [--check]
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from app.main import create_app  # noqa: E402

TARGET = ROOT.parent / "docs" / "api" / "openapi.json"


def render() -> str:
    """Return the deterministic OpenAPI JSON text for the app."""
    return (
        json.dumps(create_app().openapi(), indent=2, sort_keys=True, ensure_ascii=False)
        + "\n"
    )


def main() -> int:
    """Write the schema, or with --check fail when the file is stale."""
    text = render()
    if "--check" in sys.argv:
        current = TARGET.read_text(encoding="utf-8") if TARGET.exists() else ""
        if current.replace("\r\n", "\n") != text:
            print(
                "docs/api/openapi.json is stale; run npm run gen:api", file=sys.stderr
            )
            return 1
        return 0
    TARGET.write_text(text, encoding="utf-8", newline="\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
