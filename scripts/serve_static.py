"""Serve a built single-page app folder, falling back to index.html for routes.

Usage:
    python scripts/serve_static.py <folder> <port>

Used by main.py for the presentation deck: unlike Vite's preview server it
accepts any Host header, so a Cloudflare quick tunnel can reach it.
"""

from __future__ import annotations

import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class SpaHandler(SimpleHTTPRequestHandler):
    """Static handler that serves index.html for paths with no matching file."""

    def send_head(self):
        """Rewrite unknown non-asset paths to the SPA entry point.

        Returns:
            The file object from the base handler.
        """
        path = Path(self.translate_path(self.path))
        if not path.exists() and "." not in Path(self.path.split("?")[0]).name:
            self.path = "/index.html"
        return super().send_head()

    def log_message(self, format, *args):  # noqa: A002 - base signature
        """Keep the launcher output quiet."""


def main() -> None:
    """Start the server on 127.0.0.1."""
    folder, port = Path(sys.argv[1]).resolve(), int(sys.argv[2])
    handler = partial(SpaHandler, directory=str(folder))
    ThreadingHTTPServer(("127.0.0.1", port), handler).serve_forever()


if __name__ == "__main__":
    main()
