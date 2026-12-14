// Pure presentation helpers for the destination guidance screen.
import type { DestinationType, EvidenceRef, Redaction } from "../../api/v2/types";
import { PROVENANCE_LABEL, UNKNOWN_LABEL } from "../reports/reportModel";

export const DESTINATION_TYPE_LABEL: Record<DestinationType, string> = {
  residential: "residencial",
  commercial: "comercial",
  mixed: "misto",
};

export const REDACTION_LABEL: Record<Redaction["kind"], string> = {
  personal_data: "dado pessoal",
  access_code: "código de acesso",
};

/** "2026-11-01" becomes "01/11/2026". Null or malformed dates are unknown, never guessed. */
export function formatSourceDate(iso: string | null | undefined): string {
  if (!iso) return "Data desconhecida";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return "Data desconhecida";
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function evidenceLabel(evidence: EvidenceRef): string {
  return evidence.type === "delivery" ? `Entrega ${evidence.id}` : UNKNOWN_LABEL;
}

export function provenanceLabel(provenance: keyof typeof PROVENANCE_LABEL): string {
  return PROVENANCE_LABEL[provenance] ?? UNKNOWN_LABEL;
}

export function redactionSummary(redactions: Redaction[]): string | null {
  if (redactions.length === 0) return null;
  const parts = redactions.map((item) => `${item.count} ${REDACTION_LABEL[item.kind]}`);
  return `Dados removidos da orientação: ${parts.join(", ")}.`;
}

export function destinationTypeLabel(type: DestinationType | null | undefined): string {
  return type ? DESTINATION_TYPE_LABEL[type] : UNKNOWN_LABEL;
}
