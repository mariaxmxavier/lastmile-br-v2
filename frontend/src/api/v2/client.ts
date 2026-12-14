// Typed fetch functions for the V2 API (docs/api/contract.md).
//
// Base URL comes from NEXT_PUBLIC_API_BASE and defaults to http://localhost:8000.
// Every function resolves with the parsed JSON body or throws ApiV2Error.
import type {
  ApiErrorBody,
  DemoResetResponse,
  DestinationGuidance,
  DestinationList,
  DraftReviewRequest,
  DraftReviewResult,
  EarningsComparison,
  ExtractionDraft,
  ExtractionPreferredMode,
  ExtractionRequest,
  HealthResponse,
  IncompleteComparisonDetail,
  ReportCorrectionRequest,
  ReportDetail,
  ReportSubmitRequest,
  Report,
  RewardTiersResponse,
  ScenarioId,
  ScenarioState,
  SimulatedRewardDetail,
} from "./types";

export const DEFAULT_API_BASE = "http://localhost:8000";

/** Resolved at call time so tests can change the environment. */
export function apiBase(): string {
  const configured = process.env.NEXT_PUBLIC_API_BASE;
  return (configured && configured.trim() !== "" ? configured : DEFAULT_API_BASE).replace(/\/+$/, "");
}

export class ApiV2Error extends Error {
  readonly status: number;
  readonly detail: ApiErrorBody["detail"] | undefined;

  constructor(status: number, detail: ApiErrorBody["detail"] | undefined, message: string) {
    super(message);
    this.name = "ApiV2Error";
    this.status = status;
    this.detail = detail;
  }

  /** True for a 422 comparison that lacks required inputs. */
  get incompleteComparison(): IncompleteComparisonDetail | null {
    if (this.status === 422 && this.detail && typeof this.detail === "object" && !Array.isArray(this.detail) && "missing" in this.detail) {
      return this.detail as IncompleteComparisonDetail;
    }
    return null;
  }
}

async function request<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const init: RequestInit = { method, headers: { Accept: "application/json" } };
  if (body !== undefined) {
    init.body = JSON.stringify(body);
    (init.headers as Record<string, string>)["Content-Type"] = "application/json";
  }
  const response = await fetch(`${apiBase()}${path}`, init);
  if (!response.ok) {
    let detail: ApiErrorBody["detail"] | undefined;
    try {
      const parsed = (await response.json()) as ApiErrorBody;
      detail = parsed.detail;
    } catch {
      detail = undefined;
    }
    const message = typeof detail === "string" ? detail : `Erro ${response.status} ao chamar ${path}.`;
    throw new ApiV2Error(response.status, detail, message);
  }
  return (await response.json()) as T;
}

function query(params: Record<string, string | undefined>): string {
  const entries = Object.entries(params).filter(([, value]) => value !== undefined) as [string, string][];
  if (entries.length === 0) return "";
  return `?${new URLSearchParams(entries).toString()}`;
}

const enc = encodeURIComponent;

// ---- Health and scenario ---------------------------------------------------

export const getHealth = () => request<HealthResponse>("GET", "/health");

export const getScenario = () => request<ScenarioState>("GET", "/api/scenario");

export const setScenario = (scenarioId: ScenarioId) =>
  request<ScenarioState>("POST", "/api/scenario", { scenario_id: scenarioId });

export const resetDemo = () => request<DemoResetResponse>("POST", "/api/demo/reset");

// ---- Earnings --------------------------------------------------------------

export const getEarningsComparison = (courierId: string, timeSlot = "day") =>
  request<EarningsComparison>("GET", `/api/couriers/${enc(courierId)}/earnings/comparison${query({ time_slot: timeSlot })}`);

// ---- Rewards ---------------------------------------------------------------

export const getSimulatedRewards = (courierId: string) =>
  request<SimulatedRewardDetail>("GET", `/api/couriers/${enc(courierId)}/simulated-rewards`);

export const getRewardTiers = () => request<RewardTiersResponse>("GET", "/api/reward-tiers");

// ---- Destinations and reports ----------------------------------------------

export const listDestinations = () => request<DestinationList>("GET", "/api/destinations");

export const getDestinationGuidance = (destinationId: string) =>
  request<DestinationGuidance>("GET", `/api/destinations/${enc(destinationId)}/guidance`);

export const submitReport = (body: ReportSubmitRequest) => request<Report>("POST", "/api/reports", body);

export const getReport = (reportId: string) => request<ReportDetail>("GET", `/api/reports/${enc(reportId)}`);

export const correctReport = (reportId: string, body: ReportCorrectionRequest) =>
  request<Report>("POST", `/api/reports/${enc(reportId)}/corrections`, body);

// ---- Extraction and review -------------------------------------------------

export const createExtraction = (reportId: string, preferredMode?: ExtractionPreferredMode) => {
  const body: ExtractionRequest = preferredMode ? { preferred_mode: preferredMode } : {};
  return request<ExtractionDraft>("POST", `/api/reports/${enc(reportId)}/extractions`, body);
};

export const getDraft = (draftId: string) => request<ExtractionDraft>("GET", `/api/drafts/${enc(draftId)}`);

export const reviewDraft = (draftId: string, body: DraftReviewRequest) =>
  request<DraftReviewResult>("POST", `/api/drafts/${enc(draftId)}/review`, body);
