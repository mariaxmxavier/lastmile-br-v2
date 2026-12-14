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
 * Extraction mode for the walkthrough. The UI always sends preferred_mode "live". Fixture is the
 * default because it is deterministic and does not depend on a local model's speed. Set
 * E2E_EXTRACTION_MODE=live to exercise the local Ollama model (slow on CPU, wait is longer).
 */
export const EXTRACTION_MODE: "live" | "fixture" =
  process.env.E2E_EXTRACTION_MODE === "live" ? "live" : "fixture";

/**
 * Rewrites the preferred_mode of POST /api/reports/{id}/extractions in the browser, so the
 * request uses the contract's mechanism (ExtractionRequest.preferred_mode) with the chosen mode.
 */
export async function pinExtractionMode(page: Page, mode: "live" | "fixture" = EXTRACTION_MODE): Promise<void> {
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
