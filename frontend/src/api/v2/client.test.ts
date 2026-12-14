import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiV2Error,
  apiBase,
  createExtraction,
  getEarningsComparison,
  getScenario,
  listDestinations,
  reviewDraft,
  setScenario,
  submitReport,
} from "./client";

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("api v2 client", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    delete process.env.NEXT_PUBLIC_API_BASE;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("defaults the base URL to localhost:8000", () => {
    expect(apiBase()).toBe("http://localhost:8000");
  });

  it("uses NEXT_PUBLIC_API_BASE when set, without a trailing slash", () => {
    process.env.NEXT_PUBLIC_API_BASE = "http://api.test:9000/";
    expect(apiBase()).toBe("http://api.test:9000");
  });

  it("reads the active scenario with GET /api/scenario", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { scenario_id: "S01" }));
    const state = await getScenario();
    expect(state.scenario_id).toBe("S01");
    expect(fetchMock.mock.calls[0][0]).toBe("http://localhost:8000/api/scenario");
    expect(fetchMock.mock.calls[0][1].method).toBe("GET");
  });

  it("posts the scenario id as JSON", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { scenario_id: "S05" }));
    await setScenario("S05");
    const [, init] = fetchMock.mock.calls[0];
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ scenario_id: "S05" });
  });

  it("builds the earnings comparison path with the time slot query", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { courier_id: "COU001" }));
    await getEarningsComparison("COU001");
    expect(fetchMock.mock.calls[0][0]).toBe(
      "http://localhost:8000/api/couriers/COU001/earnings/comparison?time_slot=day",
    );
  });

  it("returns the structured incomplete-comparison detail on 422", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(422, {
        detail: {
          message: "Dados insuficientes para comparar ganhos neste turno.",
          missing: [{ platform: "fictional_platform_b", reason: "Sem observação." }],
        },
      }),
    );
    const error = await getEarningsComparison("COU001").catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiV2Error);
    expect((error as ApiV2Error).status).toBe(422);
    expect((error as ApiV2Error).incompleteComparison?.missing[0].platform).toBe("fictional_platform_b");
  });

  it("surfaces pt-BR feature-off messages from 404", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(404, { detail: "Recurso indisponível no cenário S01." }),
    );
    const error = await submitReport({
      destination_id: "DST001",
      kind: "entrance",
      text: "Entrada lateral.",
    }).catch((caught: unknown) => caught);
    expect((error as ApiV2Error).status).toBe(404);
    expect((error as ApiV2Error).message).toBe("Recurso indisponível no cenário S01.");
  });

  it("posts a submitted report with confirm flag", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(201, { report_id: "RPT-0001" }));
    await submitReport({ destination_id: "DST001", kind: "waiting", text: "Esperei.", confirm: true });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://localhost:8000/api/reports");
    expect(JSON.parse(init.body).confirm).toBe(true);
  });

  it("creates an extraction with an optional preferred mode", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(201, { draft_id: "DRF-0001" }));
    await createExtraction("RPT-0001", "fixture");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://localhost:8000/api/reports/RPT-0001/extractions");
    expect(JSON.parse(init.body)).toEqual({ preferred_mode: "fixture" });
  });

  it("sends a correct review with corrected fields", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { draft_id: "DRF-0001" }));
    await reviewDraft("DRF-0001", {
      action: "correct",
      corrected_fields: [{ field: "entrance", value: "lateral" }],
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://localhost:8000/api/drafts/DRF-0001/review");
    expect(JSON.parse(init.body).action).toBe("correct");
  });

  it("lists destinations", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { destinations: [] }));
    const list = await listDestinations();
    expect(list.destinations).toEqual([]);
    expect(fetchMock.mock.calls[0][0]).toBe("http://localhost:8000/api/destinations");
  });
});
