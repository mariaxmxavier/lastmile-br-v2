import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiV2Error, reviewDraft } from "../../api/v2/client";
import type { ExtractionDraft } from "../../api/v2/types";
import { ExtractionReview } from "./ExtractionReview";

vi.mock("../../api/v2/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/v2/client")>();
  return { ...actual, reviewDraft: vi.fn() };
});

const reviewMock = vi.mocked(reviewDraft);

function draft(overrides: Partial<ExtractionDraft> = {}): ExtractionDraft {
  return {
    draft_id: "DRF-0001",
    report_id: "RPT-0001",
    source_date: "2026-11-01",
    mode: "live",
    model_config: {
      runtime: "ollama",
      model: "llama3.2:3b",
      temperature: 0,
      prompt_version: "extraction-pt-v1",
      prompt_sha256: null,
      sdk: null,
    },
    candidate_fields: [
      {
        field: "entrance",
        value: "lateral",
        value_type: "string",
        evidence_refs: ["EV-1"],
        provenance: "reported",
        status: "suggested",
      },
    ],
    unknowns: [{ field: "wait_minutes", value: null, reason: "O relato não menciona tempo de espera." }],
    evidence: [{ evidence_id: "EV-1", report_id: "RPT-0001", quote: "Entrei pela lateral.", start: 0, end: 20 }],
    review: { status: "pending", decision: null, reviewed_at: null },
    created_at: "2026-12-14T12:00:00Z",
    ...overrides,
  };
}

function field(name: string): HTMLInputElement {
  return document.getElementById(`draft-DRF-0001-${name}`) as HTMLInputElement;
}

beforeEach(() => {
  reviewMock.mockReset();
});

afterEach(() => {
  cleanup();
});

describe("ExtractionReview", () => {
  it("shows the mode badge, the suggestion with its evidence quote, and unknowns as desconhecido", () => {
    render(<ExtractionReview draft={draft()} onReviewed={() => {}} />);

    expect(screen.getByText("Modo: ao vivo")).toBeTruthy();
    expect(field("entrance").value).toBe("lateral");
    expect(screen.getByText(/Entrei pela lateral\./)).toBeTruthy();
    expect(field("wait_minutes").value).toBe("");
    expect(field("wait_minutes").placeholder).toBe("desconhecido");
    expect(screen.getByText(/O relato não menciona tempo de espera\./)).toBeTruthy();
  });

  it("labels fixture and manual modes", () => {
    const { unmount } = render(<ExtractionReview draft={draft({ mode: "fixture" })} onReviewed={() => {}} />);
    expect(screen.getByText("Modo: fixture")).toBeTruthy();
    unmount();

    render(
      <ExtractionReview
        draft={draft({ mode: "manual_fallback", candidate_fields: [], unknowns: [], evidence: [] })}
        onReviewed={() => {}}
      />,
    );
    expect(screen.getByText("Modo: manual")).toBeTruthy();
    expect(screen.getByText(/Preencha os campos manualmente/)).toBeTruthy();
  });

  it("accept sends only the action, and is disabled once a field is edited", async () => {
    reviewMock.mockResolvedValueOnce({
      draft_id: "DRF-0001",
      review: { decision: "accepted", reviewed_at: "2026-12-14T12:05:00Z" },
      review_status: "accepted",
      published: { report_id: "RPT-0001", report_review_status: "confirmed", published_fields: {}, text: "x", redactions: [] },
    });
    const onReviewed = vi.fn();
    render(<ExtractionReview draft={draft()} onReviewed={onReviewed} />);

    fireEvent.click(screen.getByRole("button", { name: "Aceitar" }));
    await waitFor(() => expect(onReviewed).toHaveBeenCalledTimes(1));
    expect(reviewMock).toHaveBeenCalledWith("DRF-0001", { action: "accept" });
  });

  it("correct sends only changed fields with typed values", async () => {
    reviewMock.mockResolvedValueOnce({
      draft_id: "DRF-0001",
      review: { decision: "corrected", reviewed_at: "2026-12-14T12:05:00Z" },
      review_status: "corrected",
      published: null,
    });
    render(<ExtractionReview draft={draft()} onReviewed={() => {}} />);

    expect((screen.getByRole("button", { name: "Corrigir e publicar" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(field("wait_minutes"), { target: { value: "12" } });
    expect((screen.getByRole("button", { name: "Aceitar" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Corrigir e publicar" }));

    await waitFor(() => expect(reviewMock).toHaveBeenCalledTimes(1));
    expect(reviewMock).toHaveBeenCalledWith("DRF-0001", {
      action: "correct",
      corrected_fields: [{ field: "wait_minutes", value: 12 }],
    });
  });

  it("shows a field error and sends nothing when a correction is invalid", () => {
    render(<ExtractionReview draft={draft()} onReviewed={() => {}} />);
    fireEvent.change(field("wait_minutes"), { target: { value: "doze" } });
    fireEvent.click(screen.getByRole("button", { name: "Corrigir e publicar" }));
    expect(screen.getByText("Informe um número inteiro de minutos.")).toBeTruthy();
    expect(reviewMock).not.toHaveBeenCalled();
  });

  it("reject sends the reject action and keeps the report pending", async () => {
    reviewMock.mockResolvedValueOnce({
      draft_id: "DRF-0001",
      review: { decision: "rejected", reviewed_at: "2026-12-14T12:05:00Z" },
      review_status: "rejected",
      published: null,
    });
    render(<ExtractionReview draft={draft()} onReviewed={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Rejeitar" }));
    expect(await screen.findByText(/O relato continua pendente\./)).toBeTruthy();
    expect(reviewMock).toHaveBeenCalledWith("DRF-0001", { action: "reject" });
  });

  it("shows the pt-BR API message when the draft was already reviewed", async () => {
    reviewMock.mockRejectedValueOnce(new ApiV2Error(409, "Rascunho já revisado.", "Rascunho já revisado."));
    render(<ExtractionReview draft={draft()} onReviewed={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Rejeitar" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Rascunho já revisado.");
  });

  it("hides the actions for a draft that is already reviewed", () => {
    render(
      <ExtractionReview
        draft={draft({ review: { status: "accepted", decision: "accepted", reviewed_at: "2026-12-14T12:05:00Z" } })}
        onReviewed={() => {}}
      />,
    );
    expect(screen.queryByRole("button", { name: "Aceitar" })).toBeNull();
  });
});
