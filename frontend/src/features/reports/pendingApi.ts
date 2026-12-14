// Pending-report queue API. Kept next to the feature because it belongs to the report-privacy contract
// (GET /api/reports/pending). Values come only from the API.
import { ApiV2Error, apiBase } from "../../api/v2/client";
import type { Report } from "../../api/v2/types";

export interface PendingReportList {
  reports: Report[];
}

/** Lists reports still waiting for review, optionally for one destination. */
export async function listPendingReports(destinationId?: string | null): Promise<Report[]> {
  const params = new URLSearchParams();
  if (destinationId) params.set("destination_id", destinationId);
  const response = await fetch(`${apiBase()}/api/reports/pending${params.size > 0 ? `?${params.toString()}` : ""}`, { headers: { Accept: "application/json" } });
  if (!response.ok) {
    throw new ApiV2Error(response.status, undefined, `Erro ${response.status} ao listar relatos pendentes.`);
  }
  const body = (await response.json()) as PendingReportList | Report[];
  return Array.isArray(body) ? body : body.reports;
}

