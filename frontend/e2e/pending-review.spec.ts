import { expect, test } from "@playwright/test";
import { API_BASE, openTab, resetDemo } from "./helpers";

interface PendingList {
  reports: { report_id: string; destination_id: string; text: string }[];
}

test.describe("Relatos pendentes (revisão de relato semeado)", () => {
  test.beforeEach(async ({ request }) => {
    await resetDemo(request, "S05");
  });

  test("a seeded pending report is reviewed and guidance updates without reload", async ({ page, request }) => {
    const response = await request.get(`${API_BASE}/api/reports/pending`);
    expect(response.ok()).toBeTruthy();
    const pending = ((await response.json()) as PendingList).reports;
    expect(pending.length).toBeGreaterThan(0);
    const seeded = pending[0];

    await page.goto(`/assistente?destino=${seeded.destination_id}`);
    const queue = page.locator("section", { has: page.locator("#pending-title") });
    await expect(queue.getByRole("heading", { name: "Relatos pendentes" })).toBeVisible();
    const item = queue.locator(`[data-report-id="${seeded.report_id}"]`);
    await expect(item).toBeVisible();
    // Pending reports are not published yet.
    const guidance = page.locator("section", { has: page.locator("#guidance-title") });
    await expect(guidance.getByText(seeded.text, { exact: false })).toHaveCount(0);

    await item.getByRole("button", { name: "Revisar relato" }).click();
    await page.getByRole("button", { name: "Extrair com IA" }).click();

    const draft = page.locator("section", { has: page.locator("#draft-title") });
    await expect(draft.getByRole("heading", { name: "Rascunho extraído com IA" })).toBeVisible();
    const mode = await draft.locator("[data-mode]").first().getAttribute("data-mode");
    if (mode === "manual_fallback") {
      // The reason is shown in pt-BR, never as a raw code.
      await expect(draft.getByRole("status").filter({ hasText: "Preencha os campos manualmente." })).toBeVisible();
      await expect(draft.getByText(/model_|invalid_|no_matching/)).toHaveCount(0);
      // Manual drafts are completed by correcting a field.
      await draft.getByLabel("Entrada", { exact: true }).fill("principal");
      await draft.getByRole("button", { name: "Corrigir e publicar" }).click();
    } else {
      await draft.getByRole("button", { name: "Aceitar", exact: true }).click();
    }
    await expect(page.getByText(/Rascunho revisado:/)).toBeVisible();

    // No reload: the queue drops the item and guidance gains the published report.
    await expect(item).toHaveCount(0);
    await expect(guidance.getByText(/Data do relato:/).first()).toBeVisible();
    await expect(guidance.locator("li").first()).toBeVisible();
  });
});
