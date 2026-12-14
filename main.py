"""Start the LastMile BR V2 demo: API, courier app, presentation and public links.

Usage:
    python main.py                    # everything: API (:8000), app (:3000), deck (:4176) + public links
    python main.py --no-share         # everything, local only
    python main.py --no-presentation  # without the deck in ../lastmile-br-presentation
    python main.py --api-only         # only the FastAPI backend
    python main.py --skip-install     # do not run uv sync / npm ci
    python main.py --extraction-mode fixture   # live | fixture | manual (default: live)
    python main.py --api-port 8300 --app-port 3300 --deck-port 4376  # other ports

Every start uses a fresh SQLite database seeded from data/dataset, so the demo
always begins from the same S01/S05 starting facts. Press Ctrl+C to stop.
"""

from __future__ import annotations

import argparse
import os
import queue
import re
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BACKEND = ROOT / "backend"
FRONTEND = ROOT / "frontend"
DECK = ROOT.parent / "lastmile-br-presentation" / "my-deck"
PROXY_PREFIX = "/lastmile-api"

for _stream in (sys.stdout, sys.stderr):
    if hasattr(_stream, "reconfigure"):
        _stream.reconfigure(encoding="utf-8", errors="replace")


def which(name: str, hint: str) -> str:
    """Return an executable path or exit with an install hint.

    Args:
        name: Executable name.
        hint: Message shown when it is missing.

    Returns:
        Path to the executable.

    Raises:
        SystemExit: The executable is not installed.
    """
    found = shutil.which(f"{name}.cmd" if os.name == "nt" else name) or shutil.which(
        name
    )
    if not found:
        raise SystemExit(hint)
    return found


def npm() -> str:
    """Return the npm executable."""
    return which("npm", "npm não encontrado: instale o Node.js 20+.")


def uv() -> str:
    """Return the uv executable."""
    return which("uv", "uv não encontrado: instale com 'pip install uv'.")


def install(with_api: bool, with_app: bool, with_deck: bool) -> None:
    """Install dependencies that are missing.

    Args:
        with_api: Prepare the Python backend.
        with_app: Prepare the Next.js app.
        with_deck: Prepare and build the presentation deck.
    """
    if with_api:
        print("» Sincronizando dependências do backend (uv sync)…")
        subprocess.run(
            [uv(), "sync", "--python", "3.13", "--quiet"], cwd=BACKEND, check=True
        )
    if with_app and not (FRONTEND / "node_modules").exists():
        print("» Instalando dependências do app (npm ci)…")
        subprocess.run([npm(), "ci"], cwd=FRONTEND, check=True)
    if with_deck:
        if not (DECK / "node_modules").exists():
            print("» Instalando dependências da apresentação (npm ci)…")
            subprocess.run([npm(), "ci"], cwd=DECK, check=True)
        if not (DECK / "dist").exists():
            print("» Gerando a apresentação (npm run build)…")
            subprocess.run([npm(), "run", "build"], cwd=DECK, check=True)


def port_in_use(port: int) -> bool:
    """Return True when something already listens on a local port."""
    try:
        with socket.create_connection(("127.0.0.1", port), timeout=1):
            return True
    except OSError:
        return False


def wait_for(
    url: str, timeout: float = 60.0, process: subprocess.Popen | None = None
) -> bool:
    """Poll a URL until it answers with HTTP 2xx.

    Args:
        url: Address to poll.
        timeout: Seconds to wait.
        process: Child process whose early exit cancels the wait.

    Returns:
        True when the URL answered in time.
    """
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if process is not None and process.poll() is not None:
            return False
        try:
            with urllib.request.urlopen(url, timeout=3) as response:
                if 200 <= response.status < 300:
                    return True
        except (urllib.error.URLError, OSError):
            pass
        time.sleep(0.5)
    return False


def start_api(port: int, app_port: int, db_path: Path, mode: str) -> subprocess.Popen:
    """Start the FastAPI backend with uvicorn.

    Args:
        port: API port.
        app_port: App port, allowed as CORS origin.
        db_path: Fresh SQLite file for this run.
        mode: Default extraction mode.

    Returns:
        The uvicorn process.
    """
    env = os.environ.copy()
    env.update(
        LASTMILE_DB=str(db_path),
        LASTMILE_FRONTEND_ORIGIN=f"http://localhost:{app_port}",
        LASTMILE_EXTRACTION_MODE=mode,
    )
    return subprocess.Popen(
        [
            uv(),
            "run",
            "--python",
            "3.13",
            "uvicorn",
            "app.main:app",
            "--host",
            "127.0.0.1",
            "--port",
            str(port),
        ],
        cwd=BACKEND,
        env=env,
    )


def start_app(port: int, api_url: str, share: bool) -> subprocess.Popen:
    """Start the Next.js dev server.

    Args:
        port: App port.
        api_url: Backend base URL.
        share: Proxy API calls through the app origin for a single public tunnel.

    Returns:
        The dev server process.
    """
    env = os.environ.copy()
    if share:
        env["NEXT_PUBLIC_API_BASE"] = PROXY_PREFIX
        env["LASTMILE_API_PROXY_ORIGIN"] = api_url
    else:
        env["NEXT_PUBLIC_API_BASE"] = api_url
        env.pop("LASTMILE_API_PROXY_ORIGIN", None)
    return subprocess.Popen(
        [npm(), "run", "dev", "--", "--port", str(port)], cwd=FRONTEND, env=env
    )


def start_deck(port: int) -> subprocess.Popen:
    """Serve the built presentation deck.

    Args:
        port: Deck port.

    Returns:
        The preview server process.
    """
    return subprocess.Popen(
        [
            sys.executable,
            str(ROOT / "scripts" / "serve_static.py"),
            str(DECK / "dist"),
            str(port),
        ]
    )


def cloudflared() -> str | None:
    """Return the cloudflared executable, also checking default Windows folders."""
    found = shutil.which("cloudflared")
    if found or os.name != "nt":
        return found
    for variable in ("ProgramFiles", "ProgramFiles(x86)"):
        directory = os.environ.get(variable)
        if directory:
            candidate = Path(directory) / "cloudflared" / "cloudflared.exe"
            if candidate.is_file():
                return str(candidate)
    return None


def start_tunnel(
    executable: str, port: int, processes: list[subprocess.Popen]
) -> str | None:
    """Open a Cloudflare quick tunnel to a local port.

    Args:
        executable: cloudflared path.
        port: Local port to expose.
        processes: Started processes; the tunnel is appended on success.

    Returns:
        The public https URL, or None when the tunnel failed.
    """
    for attempt, delay in enumerate((5, 15, None), start=1):
        process = subprocess.Popen(
            [
                executable,
                "tunnel",
                "--no-autoupdate",
                "--protocol",
                "http2",
                "--url",
                f"http://127.0.0.1:{port}",
            ],
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            encoding="utf-8",
            errors="replace",
        )
        events: queue.Queue[tuple[str, str]] = queue.Queue()

        def read(stream, output) -> None:
            """Report the tunnel URL or a failure from cloudflared output."""
            with stream:
                for line in stream:
                    match = re.search(r"https://[a-z0-9-]+\.trycloudflare\.com\b", line)
                    if match:
                        output.put(("url", match.group()))
                    elif "status 429" in line.lower():
                        output.put(("limited", line.strip()))
            output.put(("exit", ""))

        threading.Thread(
            target=read, args=(process.stdout, events), daemon=True
        ).start()
        try:
            kind, value = events.get(timeout=40)
        except queue.Empty:
            kind, value = "timeout", ""
        if kind == "url":
            processes.append(process)
            return value
        stop([process])
        print(f"✗ Túnel Cloudflare falhou ({attempt}/3): {kind}", file=sys.stderr)
        if kind != "limited" or delay is None:
            return None
        time.sleep(delay)
    return None


def stop(processes: list[subprocess.Popen]) -> None:
    """Stop the processes this script started, including their children."""
    for process in processes:
        if process.poll() is not None:
            continue
        if os.name == "nt":
            subprocess.run(
                ["taskkill", "/PID", str(process.pid), "/T", "/F"], capture_output=True
            )
        else:
            process.terminate()
    for process in processes:
        try:
            process.wait(timeout=10)
        except subprocess.TimeoutExpired:
            process.kill()


def main() -> int:
    """Parse arguments, start the requested parts and wait for Ctrl+C.

    Returns:
        Process exit code.
    """
    parser = argparse.ArgumentParser(description="Inicia o demo LastMile BR V2.")
    parser.add_argument("--api-only", action="store_true", help="só o backend")
    parser.add_argument("--presentation", action=argparse.BooleanOptionalAction, default=True, help="serve o deck (padrão: sim)")
    parser.add_argument(
        "--share", action=argparse.BooleanOptionalAction, default=True, help="links públicos via cloudflared (padrão: sim)"
    )
    parser.add_argument("--skip-install", action="store_true")
    parser.add_argument("--api-port", type=int, default=8000)
    parser.add_argument("--app-port", type=int, default=3000)
    parser.add_argument("--deck-port", type=int, default=4176)
    parser.add_argument(
        "--extraction-mode", choices=("live", "fixture", "manual"), default="live"
    )
    args = parser.parse_args()
    with_app = not args.api_only
    with_deck = args.presentation and not args.api_only
    if with_deck and not DECK.is_dir():
        print(f"» Apresentação não encontrada em {DECK}; seguindo sem ela.")
        with_deck = False

    ports = [args.api_port] + [args.app_port] * with_app + [args.deck_port] * with_deck
    busy = [port for port in ports if port_in_use(port)]
    if busy:
        print(f"✗ Portas já em uso: {busy}. Use --*-port.", file=sys.stderr)
        return 1

    processes: list[subprocess.Popen] = []
    db_dir = Path(tempfile.mkdtemp(prefix="lastmile-v2-"))
    api_url = f"http://127.0.0.1:{args.api_port}"
    links: list[str] = []
    try:
        if not args.skip_install:
            install(True, with_app, with_deck)

        api = start_api(
            args.api_port, args.app_port, db_dir / "lastmile.db", args.extraction_mode
        )
        processes.append(api)
        if not wait_for(f"{api_url}/health", process=api):
            print("✗ A API não respondeu em /health.", file=sys.stderr)
            return 1
        print(
            f"✓ API: {api_url}  (docs: {api_url}/docs, extração: {args.extraction_mode})"
        )
        if args.extraction_mode == "live":
            print(
                "  A extração ao vivo usa o Ollama local (llama3.2:3b); sem ele, cai para manual."
            )

        if with_app:
            app = start_app(args.app_port, api_url, args.share)
            processes.append(app)
            app_url = f"http://localhost:{args.app_port}"
            if not wait_for(app_url, timeout=180, process=app):
                print("✗ O app não respondeu.", file=sys.stderr)
                return 1
            print(f"✓ App do entregador: {app_url}")

        if with_deck:
            deck = start_deck(args.deck_port)
            processes.append(deck)
            deck_url = f"http://127.0.0.1:{args.deck_port}"
            if wait_for(deck_url, timeout=60, process=deck):
                print(f"✓ Apresentação: {deck_url}/s/lastmile")
            else:
                print("✗ A apresentação não respondeu.", file=sys.stderr)

        if args.share:
            executable = cloudflared()
            if not executable:
                print("✗ Instale o cloudflared para compartilhar.", file=sys.stderr)
            else:
                targets = (
                    [("App", args.app_port, "")]
                    if with_app
                    else [("API", args.api_port, "/docs")]
                )
                if with_deck:
                    targets.append(("Apresentação", args.deck_port, "/s/lastmile"))
                for name, port, path in targets:
                    url = start_tunnel(executable, port, processes)
                    if url and wait_for(url, timeout=60):
                        links.append(f"✓ {name} público: {url}{path}")
                    else:
                        links.append(f"✗ {name}: túnel indisponível, use o link local.")
                print("\n".join(links), flush=True)
                print("  Links temporários: valem enquanto este processo rodar.")

        print("Ctrl+C para encerrar.")
        while all(process.poll() is None for process in processes):
            time.sleep(1)
        print("✗ Um dos processos terminou; encerrando.", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        return 0
    finally:
        stop(processes)
        shutil.rmtree(db_dir, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
