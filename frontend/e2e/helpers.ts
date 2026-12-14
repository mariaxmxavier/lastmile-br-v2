import { expect, type APIRequestContext, type Page } from "@playwright/test";

/** Backend base URL used by the Node-side setup calls. Matches playwright.config.ts. */
export const API_BASE = `http://127.0.0.1:${process.env.E2E_API_PORT ?? 8100}`;

export type ScenarioId = "S01" | "S05";

/**
 * Resets the demo database to the seeded facts and selects a scenario through the public API.
 * Run before each walkthrough so the two scenarios start from the same facts.
 */
export async function resetDemo(request: APIRequestContext, scenario: ScenarioId): Promise<void> {
  const reset = await request.post(`${API_BASE}/api/demo/reset`);
  expect(reset.ok(), `POST /api/demo/reset failed: ${reset.status()}`).toBeTruthy();

  const select = await request.post(`${API_BASE}/api/scenario`, {
    data: { scenario_id: scenario },
  });
  expect(select.ok(), `POST /api/scenario failed: ${select.status()}`).toBeTruthy();
  const body = (await select.json()) as { scenario_id: string };
  expect(body.scenario_id).toBe(scenario);
}

/** Waits until the scenario switcher reports the active scenario and its resources. */
export async function expectActiveScenario(page: Page, scenario: ScenarioId): Promise<void> {
  const group = page.getByRole("group", { name: "Escolher cenário" });
  await expect(group.getByRole("button", { name: new RegExp(scenario) })).toHaveAttribute("aria-pressed", "true");
}

/**
 * Extraction mode override. By default the UI sends no preferred_mode and the backend default
 * applies. Set E2E_EXTRACTION_MODE=live or fixture to pin the mode in the request body. Live runs the
 * local Ollama model (slow on CPU) and is used only by the optional live-extraction spec.
 */
export const EXTRACTION_MODE: "live" | "fixture" | null =
  process.env.E2E_EXTRACTION_MODE === "live" ? "live" : process.env.E2E_EXTRACTION_MODE === "fixture" ? "fixture" : null;

/** Rewrites preferred_mode of POST /api/reports/{id}/extractions when a mode is pinned. No-op otherwise. */
export async function pinExtractionMode(page: Page, mode: "live" | "fixture" | null = EXTRACTION_MODE): Promise<void> {
  if (mode === null) return;
  await page.route(/\/api\/reports\/[^/]+\/extractions$/, async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    const body = (route.request().postDataJSON() ?? {}) as Record<string, unknown>;
    await route.continue({ postData: JSON.stringify({ ...body, preferred_mode: mode }) });
  });
}

/** Opens the mobile bottom-navigation entry by its pt-BR label. */
export async function openTab(page: Page, label: string): Promise<void> {
  await page.getByRole("link", { name: label, exact: true }).click();
}

