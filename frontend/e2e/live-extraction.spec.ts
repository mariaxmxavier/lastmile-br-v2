import { expect, test } from "@playwright/test";
import { EXTRACTION_MODE, openTab, pinExtractionMode, resetDemo } from "./helpers";

// Optional: needs a local Ollama model and is slow on CPU. Runs only with E2E_EXTRACTION_MODE=live.
test.describe("Extração ao vivo (opcional)", () => {
  test.skip(EXTRACTION_MODE !== "live", "Defina E2E_EXTRACTION_MODE=live para executar.");
  test.setTimeout(200_000);

  test.beforeEach(async ({ request }) => {
    await resetDemo(request, "S05");
  });

  test("live extraction produces a draft with a mode badge", async ({ page }) => {
    await pinExtractionMode(page, "live");
    await page.goto("/");
    await openTab(page, "Assistente");
    const form = page.getByRole("form", { name: "Novo relato do destino" });
    await form.locator("textarea").fill("Entrei pelo portão azul e esperei uns 10 minutos.");
    await form.getByLabel(/Confirmo que o relato está correto/).check();
    await form.getByRole("button", { name: "Salvar relato" }).click();
    await page.getByRole("button", { name: "Extrair com IA" }).click();
    const draft = page.locator("section", { has: page.locator("#draft-title") });
    await expect(draft.getByRole("heading", { name: "Rascunho extraído com IA" })).toBeVisible({ timeout: 150_000 });
    await expect(draft.locator("[data-mode]").first()).toHaveAttribute("data-mode", /^(live|manual_fallback|fixture)$/);
  });
});
