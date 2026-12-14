import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "@playwright/test";

// End-to-end walkthroughs run against the real FastAPI backend and the Next.js dev server.
// Both are started by the webServer entries below. The backend uses an isolated SQLite file
// under test-results/ so the developer database is never touched.
//
// Extraction: the frontend always sends preferred_mode "live". The walkthrough rewrites that field
// to "fixture" by default (see e2e/helpers.ts pinExtractionMode) so the run is deterministic. Set
// E2E_EXTRACTION_MODE=live to use the local Ollama model instead. The backend has no environment
// switch for extraction mode; the mode travels in the request body.

const frontendDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(frontendDir, "..");
const backendDir = path.join(repoRoot, "backend");
const e2eDbPath = path.join(frontendDir, "test-results", "e2e", "lastmile-e2e.db");

// Non-default ports so a server left running from another project (for example the V1 mock on 8000
// or a Next dev server on 3000) is never picked up by mistake. Override with E2E_API_PORT / E2E_WEB_PORT.
const API_PORT = Number(process.env.E2E_API_PORT ?? 8100);
const WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 3100);
const API_BASE = `http://127.0.0.1:${API_PORT}`;
const WEB_BASE = `http://localhost:${WEB_PORT}`;

// iPhone-sized viewport with Chromium (Playwright's iPhone descriptor defaults to WebKit).
const mobile = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
};

export default defineConfig({
  testDir: "./e2e",
  // Both walkthroughs reset and mutate the same database, so they must run one at a time.
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: process.env.E2E_EXTRACTION_MODE === "live" ? 200_000 : 90_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  outputDir: path.join(frontendDir, "test-results", "playwright"),
  use: {
    baseURL: WEB_BASE,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "mobile-chromium",
      use: mobile,
    },
  ],
  webServer: [
    {
      command: `uv run --python 3.13 uvicorn app.main:app --host 127.0.0.1 --port ${API_PORT}`,
      cwd: backendDir,
      url: `${API_BASE}/health`,
      // Never reuse: a foreign server on this port would silently answer the walkthroughs.
      reuseExistingServer: false,
      timeout: 180_000,
      env: {
        LASTMILE_DB: e2eDbPath,
        LASTMILE_FRONTEND_ORIGIN: WEB_BASE,
      },
    },
    {
      command: `npm run dev -- --port ${WEB_PORT}`,
      cwd: frontendDir,
      url: WEB_BASE,
      reuseExistingServer: false,
      timeout: 180_000,
      env: {
        NEXT_PUBLIC_API_BASE: API_BASE,
      },
    },
  ],
});
