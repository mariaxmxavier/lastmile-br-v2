import { expect, test } from "@playwright/test";
import { expectActiveScenario, openTab, resetDemo } from "./helpers";

test.describe("S01 mobile walkthrough (iFood convencional)", () => {
  test.beforeEach(async ({ request }) => {
    await resetDemo(request, "S01");
  });

  test("no LastMile capability is visible", async ({ page }) => {
    // 1. The switcher reports that no LastMile resource is active.
    await page.goto("/");
    await expectActiveScenario(page, "S01");
    await expect(page.getByText("Nenhum recurso LastMile neste cenário.")).toBeVisible();

    // 2. The shift card shows the conventional facts only: no comparison, no simulated rewards.
    const shift = page.locator("section", { has: page.locator("#home-shift") });
    await expect(page.locator("#home-shift")).toBeVisible();
    await expect(shift.getByText("Detalhes do turno indisponíveis neste cenário.")).toBeVisible();
    await expect(shift.getByText("Recompensa simulada")).toHaveCount(0);
    await expect(shift.getByText(/Não medido:/)).toHaveCount(0);
    await expect(shift.getByText(/\/h/)).toHaveCount(0);

    // 3. Earnings screen does not show simulated rewards.
    await openTab(page, "Ganhos");
    await expect(page.getByText("Recompensa simulada")).toHaveCount(0);
    await expect(page.getByText("Recompensas simuladas")).toHaveCount(0);

    // 4. The route assistant (report and guidance) is hidden in S01.
    await page.goto("/assistente");
    await expectActiveScenario(page, "S01");
    await expect(page.getByRole("heading", { name: "Orientação da rota" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Relatar neste destino" })).toHaveCount(0);
    await expect(page.getByRole("form", { name: "Novo relato do destino" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Extrair com IA" })).toHaveCount(0);
  });
});
