import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { reviewDraft } from "../../api/v2/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiV2Error,
  correctReport,
  createExtraction,
  getDestinationGuidance,
  getScenario,
  listDestinations,
  submitReport,
} from "../../api/v2/client";
import type { DestinationGuidance, ExtractionDraft, Report, ScenarioState } from "../../api/v2/types";
import { listPendingReports } from "../reports/pendingApi";
import { RouteAssistantScreen } from "./RouteAssistantScreen";

vi.mock("../../api/v2/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/v2/client")>();
  return {
    ...actual,
    getScenario: vi.fn(),
    listDestinations: vi.fn(),
    getDestinationGuidance: vi.fn(),
    submitReport: vi.fn(),
    createExtraction: vi.fn(),
    reviewDraft: vi.fn(),
    correctReport: vi.fn(),
  };
});

vi.mock("../reports/pendingApi", () => ({ listPendingReports: vi.fn() }));
const pendingMock = vi.mocked(listPendingReports);
const getScenarioMock = vi.mocked(getScenario);
const listMock = vi.mocked(listDestinations);
const guidanceMock = vi.mocked(getDestinationGuidance);
const submitMock = vi.mocked(submitReport);
const extractMock = vi.mocked(createExtraction);
const correctMock = vi.mocked(correctReport);

function scenario(enabled: boolean): ScenarioState {
  return {
    scenario_id: enabled ? "S05" : "S01",
    dataset_version: "1.0.0",
    operation: enabled ? "conventional_ifood_with_lastmile" : "conventional_ifood",
    purpose: "Teste funcional.",
    features: {
      rewards: enabled,
      reward_tiers: enabled,
      cross_platform_earnings_comparison: enabled,
      collaborative_reports: enabled,
      assisted_extraction: enabled,
    },
    available_scenarios: ["S01", "S05"],
    provenance: "synthetic",
  };
}

const guidance: DestinationGuidance = {
  destination_id: "DST001",
  destination_type: "residential",
  provenance: "synthetic",
  guidance: [
    {
      report_id: "RPT-0001",
      kind: "entrance",
      text: "A entrada principal fica no portão azul.",
      source_date: "2026-11-01",
      provenance: "reported",
      review: { status: "confirmed", decision: "confirmed_by_submitter", reviewed_at: "2026-12-14T12:00:00Z" },
      evidence: [{ type: "delivery", id: "DEL001" }],
      published_fields: { entrance: "principal" },
      redactions: [{ kind: "access_code", count: 1 }],
    },
  ],
  conflicts: [
    {
      conflict_id: "CFL-DST001-entrance",
      kind: "entrance",
      report_ids: ["RPT-0001", "RPT-0002"],
      summary: "Relatos confirmados indicam entradas diferentes.",
      status: "open",
    },
  ],
  unconfirmed_report_count: 1,
};

const savedReport: Report = {
  report_id: "RPT-0100",
  destination_id: "DST001",
  courier_id: null,
  delivery_id: null,
  kind: "entrance",
  text: "Entrei pela lateral.",
  source_date: null,
  origin: "submitted",
  revision: 1,
  provenance: "reported",
  review: { status: "pending", decision: null, reviewed_at: null },
};

const draft: ExtractionDraft = {
  draft_id: "DRF-0001",
  report_id: "RPT-0100",
  source_date: null,
  mode: "live",
  model_config: { runtime: "ollama", model: "llama3.2:3b", temperature: 0, prompt_version: "extraction-pt-v1", prompt_sha256: null, sdk: null },
  candidate_fields: [],
  unknowns: [{ field: "entrance", value: null, reason: "Sem entrada citada." }],
  evidence: [],
  review: { status: "pending", decision: null, reviewed_at: null },
  created_at: "2026-12-14T12:00:00Z",
};

beforeEach(() => {
  listMock.mockResolvedValue({ destinations: [{ destination_id: "DST001", destination_type: "residential", provenance: "synthetic", entrances: [] }] });
  guidanceMock.mockResolvedValue(guidance);
  submitMock.mockResolvedValue(savedReport);
  pendingMock.mockResolvedValue([]);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("RouteAssistantScreen", () => {
  it("is hidden in S01 and makes no destination calls", async () => {
    getScenarioMock.mockResolvedValueOnce(scenario(false));
    const { container } = render(<RouteAssistantScreen />);
    await waitFor(() => expect(getScenarioMock).toHaveBeenCalled());
    expect(container.textContent).toBe("");
    expect(listMock).not.toHaveBeenCalled();
    expect(guidanceMock).not.toHaveBeenCalled();
  });

  it("shows guidance with date, evidence, redactions and open conflicts in S05", async () => {
    getScenarioMock.mockResolvedValueOnce(scenario(true));
    render(<RouteAssistantScreen />);

    expect(await screen.findByText("A entrada principal fica no portão azul.")).toBeTruthy();
    expect(screen.getByText(/Data do relato: 01\/11\/2026/)).toBeTruthy();
    expect(screen.getByText("Entrega DEL001")).toBeTruthy();
    expect(screen.getByText(/1 código de acesso/)).toBeTruthy();
    expect(screen.getByText(/Relatos confirmados indicam entradas diferentes\./)).toBeTruthy();
    expect(screen.getByText(/1 relato aguarda confirmação/)).toBeTruthy();
    expect(guidanceMock).toHaveBeenCalledWith("DST001");
  });

  it("opens the destination named in the query when it exists", async () => {
    listMock.mockResolvedValueOnce({
      destinations: [
        { destination_id: "DST001", destination_type: "residential", provenance: "synthetic", entrances: [] },
        { destination_id: "DST002", destination_type: "commercial", provenance: "synthetic", entrances: [] },
      ],
    });
    getScenarioMock.mockResolvedValueOnce(scenario(true));
    render(<RouteAssistantScreen initialDestinationId="DST002" />);
    await waitFor(() => expect(guidanceMock).toHaveBeenCalledWith("DST002"));
  });

  it("saves a report, extracts with AI, and shows the draft in live mode", async () => {
    getScenarioMock.mockResolvedValueOnce(scenario(true));
    extractMock.mockResolvedValueOnce(draft);
    render(<RouteAssistantScreen />);
    await screen.findByText("A entrada principal fica no portão azul.");

    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Entrei pela lateral." } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar relato" }));
    fireEvent.click(await screen.findByRole("button", { name: "Extrair com IA" }));

    expect(await screen.findByText("Modo: ao vivo")).toBeTruthy();
    expect(extractMock).toHaveBeenCalledWith("RPT-0100");
    expect(screen.getByText("Rascunho extraído com IA")).toBeTruthy();
  });

  it("offers manual completion when the model call fails", async () => {
    getScenarioMock.mockResolvedValueOnce(scenario(true));
    extractMock.mockRejectedValueOnce(new ApiV2Error(503, "offline", "offline"));
    correctMock.mockResolvedValueOnce({ ...savedReport, text: "Entrei pela lateral, portão fechado." });
    render(<RouteAssistantScreen />);
    await screen.findByText("A entrada principal fica no portão azul.");

    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Entrei pela lateral." } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar relato" }));
    fireEvent.click(await screen.findByRole("button", { name: "Extrair com IA" }));

    expect(await screen.findByText(/Conclua o relato manualmente/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Concluir manualmente" }));
    await waitFor(() =>
      expect(correctMock).toHaveBeenCalledWith("RPT-0100", {
        text: "Entrei pela lateral.",
        kind: "entrance",
        source_date: null,
      }),
    );
  });

  it("lists pending reports, reviews one, and refreshes guidance and queue without reload", async () => {
    getScenarioMock.mockResolvedValueOnce(scenario(true));
    pendingMock.mockResolvedValueOnce([savedReport]).mockResolvedValue([]);
    extractMock.mockResolvedValueOnce({ ...draft, mode: "manual_fallback", fallback_reason: "connection_error" } as ExtractionDraft);
    vi.mocked(reviewDraft).mockResolvedValueOnce({
      draft_id: "DRF-0001",
      review: { decision: "accepted", reviewed_at: "2026-12-14T12:05:00Z" },
      review_status: "accepted",
      published: null,
    } as never);
    render(<RouteAssistantScreen />);

    expect(await screen.findByText("Relatos pendentes")).toBeTruthy();
    fireEvent.click(await screen.findByRole("button", { name: "Revisar relato" }));
    fireEvent.click(await screen.findByRole("button", { name: "Extrair com IA" }));
    expect(await screen.findByText(/O modelo local não está disponível\./)).toBeTruthy();

    const guidanceCalls = guidanceMock.mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: "Rejeitar" }));
    await waitFor(() => expect(guidanceMock.mock.calls.length).toBeGreaterThan(guidanceCalls));
    await waitFor(() => expect(screen.getByText("Nenhum relato pendente neste destino.")).toBeTruthy());
  });
});

