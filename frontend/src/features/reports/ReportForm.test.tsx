import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiV2Error, submitReport } from "../../api/v2/client";
import { ReportForm } from "./ReportForm";

vi.mock("../../api/v2/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/v2/client")>();
  return { ...actual, submitReport: vi.fn() };
});

const submitMock = vi.mocked(submitReport);

const savedReport = {
  report_id: "RPT-0100",
  destination_id: "DST001",
  courier_id: null,
  delivery_id: null,
  kind: "waiting" as const,
  text: "Esperei dez minutos.",
  source_date: null,
  origin: "submitted" as const,
  revision: 1,
  provenance: "reported" as const,
  review: { status: "pending" as const, decision: null, reviewed_at: null },
};

beforeEach(() => {
  submitMock.mockReset();
});

afterEach(() => {
  cleanup();
});

describe("ReportForm", () => {
  it("offers the four report kinds and submits the chosen kind with confirm false by default", async () => {
    submitMock.mockResolvedValueOnce(savedReport);
    const onSubmitted = vi.fn();
    render(<ReportForm destinationId="DST001" onSubmitted={onSubmitted} />);

    expect(screen.getByLabelText("Entrada")).toBeTruthy();
    expect(screen.getByLabelText("Espera")).toBeTruthy();
    expect(screen.getByLabelText("Incidente")).toBeTruthy();
    expect(screen.getByLabelText("Pagamento")).toBeTruthy();

    fireEvent.click(screen.getByLabelText("Espera"));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "  Esperei dez minutos.  " } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar relato" }));

    await waitFor(() => expect(onSubmitted).toHaveBeenCalledWith(savedReport));
    expect(submitMock).toHaveBeenCalledWith({
      destination_id: "DST001",
      courier_id: null,
      delivery_id: null,
      kind: "waiting",
      text: "Esperei dez minutos.",
      source_date: null,
      confirm: false,
    });
  });

  it("blocks an empty report without calling the API", () => {
    render(<ReportForm destinationId="DST001" onSubmitted={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Salvar relato" }));
    expect(screen.getByText("Escreva o relato antes de salvar.")).toBeTruthy();
    expect(submitMock).not.toHaveBeenCalled();
  });

  it("shows the API message when saving fails", async () => {
    submitMock.mockRejectedValueOnce(new ApiV2Error(404, "Destino não encontrado.", "Destino não encontrado."));
    render(<ReportForm destinationId="DST001" onSubmitted={() => {}} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Portão azul." } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar relato" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Destino não encontrado.");
  });
});
