import { apiBase } from "../../api/v2/client";

/** One market evidence record. Field names follow data/dataset/market-evidence/evidence.csv; unknown stays null. */
export interface MarketEvidenceItem {
  evidence_id: string;
  source_id: string | null;
  description: string;
  value: string | number | null;
  unit: string | null;
  period: string | null;
  scope: string | null;
  provenance: string | null;
  verification_state: string | null;
}

export type MarketEvidenceResult = { status: "ready"; items: MarketEvidenceItem[] } | { status: "absent" };

function text(v: unknown): string | null {
  return typeof v === "string" && v.trim() !== "" ? v : null;
}

/** Accepts `[...]`, `{items: [...]}` or `{evidence: [...]}`. Anything else is treated as no items. */
export function parseMarketEvidence(body: unknown): MarketEvidenceItem[] {
  const list = Array.isArray(body)
    ? body
    : body && typeof body === "object"
      ? ((body as Record<string, unknown>).items ?? (body as Record<string, unknown>).evidence)
      : null;
  if (!Array.isArray(list)) return [];
  return list.flatMap((raw): MarketEvidenceItem[] => {
    if (!raw || typeof raw !== "object") return [];
    const r = raw as Record<string, unknown>;
    const id = text(r.evidence_id);
    const description = text(r.description);
    if (!id || !description) return [];
    const value = typeof r.value === "number" || typeof r.value === "string" ? r.value : null;
    return [
      {
        evidence_id: id,
        source_id: text(r.source_id),
        description,
        value: value === "" ? null : value,
        unit: text(r.unit),
        period: text(r.period),
        scope: text(r.scope),
        provenance: text(r.provenance),
        verification_state: text(r.verification_state),
      },
    ];
  });
}

/** GET /api/market-evidence. Any failure (404, network, bad body) means the endpoint is absent. */
export async function loadMarketEvidence(): Promise<MarketEvidenceResult> {
  try {
    const response = await fetch(`${apiBase()}/api/market-evidence`, { headers: { Accept: "application/json" } });
    if (!response.ok) return { status: "absent" };
    const items = parseMarketEvidence(await response.json());
    return items.length > 0 ? { status: "ready", items } : { status: "absent" };
  } catch {
    return { status: "absent" };
  }
}
