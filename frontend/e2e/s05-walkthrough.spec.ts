import { expect, test } from "@playwright/test";
import { EXTRACTION_MODE, expectActiveScenario, openTab, pinExtractionMode, resetDemo } from "./helpers";

const REPORT_TEXT = "A entrada fica no portão azul, ao lado da padaria.";
// Live extraction runs the local model on CPU and can take a minute or more.
const DRAFT_TIMEOUT = EXTRACTION_MODE === "live" ? 120_000 : 60_000;

test.describe("S05 mobile walkthrough (iFood com LastMile)", () => {
  test.beforeEach(async ({ request }) => {
    await resetDemo(request, "S05");
  });

  test("shift, comparison, simulated rewards, report, extraction review and guidance", async ({ page }) => {
    await pinExtractionMode(page);

    // 1. The shift card shows the conventional facts, the comparison and the simulated rewards.
    await page.goto("/");
    await expectActiveScenario(page, "S05");
    await expect(page.getByText("Recursos ativos:")).toBeVisible();

    const shift = page.locator("section", { has: page.locator("#home-shift") });
    await expect(page.locator("#home-shift")).toBeVisible();
    await expect(shift.getByText("Tempo trabalhado", { exact: true })).toBeVisible();
    await expect(shift.getByText("Entregas", { exact: true })).toBeVisible();

    // Comparison: at least two platform rows, each with an hourly rate and a claim status.
    await expect(shift.getByText(/\/h/).first()).toBeVisible();
    expect(await shift.getByText(/\/h/).count()).toBeGreaterThanOrEqual(2);
    await expect(shift.getByText(/Não medido:/)).toBeVisible();

    // Simulated rewards: conventional payment is separate from the simulated reward, with the disclaimer.
    await expect(shift.getByText("Recompensa simulada").first()).toBeVisible();
    await expect(shift.getByText("Recompensa simulada: não é pagamento nem autorização de pagamento.")).toBeVisible();

    // 2. The route assistant is reachable from the bottom navigation and renders the report form.
    await openTab(page, "Assistente");
    await expect(page.getByRole("heading", { name: "Orientação da rota" })).toBeVisible();
    await expect(page.getByRole("combobox")).toBeVisible();

    const form = page.getByRole("form", { name: "Novo relato do destino" });
    await expect(form).toBeVisible();
    // The "Relato" label also contains the character counter and privacy hint, so target the textarea.
    await form.locator("textarea").fill(REPORT_TEXT);
    await form.getByLabel(/Confirmo que o relato está correto/).check();
    await form.getByRole("button", { name: "Salvar relato" }).click();

    // 3. The report is saved and offered for AI extraction.
    await expect(page.getByRole("status").filter({ hasText: "Relato salvo." })).toBeVisible();
    const extractButton = page.getByRole("button", { name: "Extrair com IA" });
    await expect(extractButton).toBeVisible();
    await extractButton.click();

    // 4. The draft shows its mode badge and unknown fields stay unknown. Live fails without Ollama,
    //    so the backend answers with a fixture or a manual draft. Any of these modes is acceptable.
    const draft = page.locator("section", { has: page.locator("#draft-title") });
    await expect(draft.getByRole("heading", { name: "Rascunho extraído com IA" })).toBeVisible({ timeout: DRAFT_TIMEOUT });
    const modeBadge = draft.locator("[data-mode]").first();
    await expect(modeBadge).toHaveAttribute("data-mode", /^(live|fixture|manual_fallback)$/);
    if (EXTRACTION_MODE === "fixture") {
      // Fixture mode is requested explicitly; the backend answers with a fixture or a manual draft.
      await expect(modeBadge).toHaveAttribute("data-mode", /^(fixture|manual_fallback)$/);
    }
    await expect(draft.getByText("desconhecido").first()).toBeVisible();

    // 5. Human review: accept the draft.
    await draft.getByRole("button", { name: "Aceitar", exact: true }).click();
    await expect(page.getByText(/Rascunho revisado:/)).toBeVisible();

    // 6. Guidance for the destination shows the reviewed report with its date and provenance.
    await page.reload();
    await expectActiveScenario(page, "S05");
    await openTab(page, "Assistente");
    const guidance = page.locator("section", { has: page.locator("#guidance-title") });
    await expect(guidance).toBeVisible();
    await expect(guidance.getByText(REPORT_TEXT)).toBeVisible();
    await expect(guidance.getByText(/Data do relato:/).first()).toBeVisible();
  });
});


