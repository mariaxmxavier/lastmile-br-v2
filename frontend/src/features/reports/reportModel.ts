// Pure helpers for the destination report flow. No React, no fetch.
// Values come only from the API; a missing value is shown as "desconhecido", never invented.
import type {
  CorrectedField,
  ExtractionDraft,
  ExtractionField,
  ExtractionMode,
  Provenance,
  ReportKind,
} from "../../api/v2/types";

/** Draft as returned by the extraction contract, which adds an optional fallback_reason for manual drafts. */
export type ExtractionDraftView = ExtractionDraft & { fallback_reason?: string | null };

export const UNKNOWN_LABEL = "desconhecido";
export const REPORT_TEXT_MAX = 500;

export const REPORT_KIND_OPTIONS: { kind: ReportKind; label: string }[] = [
  { kind: "entrance", label: "Entrada" },
  { kind: "waiting", label: "Espera" },
  { kind: "incident", label: "Incidente" },
  { kind: "payment", label: "Pagamento" },
];

export interface ExtractionFieldOption {
  field: ExtractionField;
  label: string;
  type: "string" | "integer";
}

export const EXTRACTION_FIELD_OPTIONS: ExtractionFieldOption[] = [
  { field: "entrance", label: "Entrada", type: "string" },
  { field: "wait_minutes", label: "Espera (minutos)", type: "integer" },
  { field: "incident", label: "Incidente", type: "string" },
  { field: "payment_note", label: "Observação de pagamento", type: "string" },
];

export const MODE_BADGE: Record<ExtractionMode, { label: string; hint: string }> = {
  live: { label: "ao vivo", hint: "Sugestão gerada pelo modelo local agora." },
  fixture: { label: "fixture", hint: "Caso de avaliação da pesquisa, retornado sem alterações." },
  manual_fallback: { label: "manual", hint: "Modelo indisponível. Preencha os campos." },
};

/** Why a draft is manual. Unknown codes fall back to a generic pt-BR message; null stays unknown. */
export const FALLBACK_REASON_LABEL: Record<string, string> = {
  timeout: "O modelo demorou demais para responder.",
  connection_error: "O modelo local não está disponível.",
  invalid_json: "O modelo devolveu uma resposta que não é JSON válido.",
  schema_error: "O modelo devolveu uma resposta fora do formato esperado.",
  ungrounded: "Nenhum valor proposto pelo modelo está apoiado no texto do relato.",
};

export function fallbackReasonText(reason: string | null | undefined): string {
  if (!reason) return "O modelo não respondeu.";
  return FALLBACK_REASON_LABEL[reason] ?? "O modelo não respondeu.";
}

export const PROVENANCE_LABEL: Record<Provenance, string> = {
  synthetic: "sintético",
  reported: "relato",
  verified: "verificado",
  derived: "derivado",
  real_aggregate: "agregado real",
};

export function kindLabel(kind: ReportKind | null): string {
  return REPORT_KIND_OPTIONS.find((option) => option.kind === kind)?.label ?? UNKNOWN_LABEL;
}

/** Trims and validates report text the same way the API does (1 to 500 characters). */
export function normalizeReportText(raw: string): { ok: true; text: string } | { ok: false; message: string } {
  const text = raw.trim();
  if (text.length === 0) return { ok: false, message: "Escreva o relato antes de salvar." };
  if (text.length > REPORT_TEXT_MAX) {
    return { ok: false, message: `O relato pode ter no máximo ${REPORT_TEXT_MAX} caracteres.` };
  }
  return { ok: true, text };
}

/** Empty input means unknown and maps to null. */
export function normalizeSourceDate(raw: string): string | null {
  const trimmed = raw.trim();
  return trimmed === "" ? null : trimmed;
}

/** Editable draft state: one string per field, "" meaning unknown. */
export type DraftEdits = Record<ExtractionField, string>;

export function originalFieldText(draft: ExtractionDraft, field: ExtractionField): string {
  const candidate = draft.candidate_fields.find((item) => item.field === field);
  return candidate && candidate.value !== null && candidate.value !== undefined ? String(candidate.value) : "";
}

export function initialEdits(draft: ExtractionDraft): DraftEdits {
  return Object.fromEntries(
    EXTRACTION_FIELD_OPTIONS.map((option) => [option.field, originalFieldText(draft, option.field)]),
  ) as DraftEdits;
}

export type ParsedFieldValue = { ok: true; value: string | number | null } | { ok: false; message: string };

export function parseFieldInput(option: ExtractionFieldOption, raw: string): ParsedFieldValue {
  const trimmed = raw.trim();
  if (trimmed === "") return { ok: true, value: null };
  if (option.type === "integer") {
    if (!/^\d+$/.test(trimmed)) return { ok: false, message: "Informe um número inteiro de minutos." };
    return { ok: true, value: Number(trimmed) };
  }
  return { ok: true, value: trimmed };
}

/** Fields whose edited text differs from the model suggestion. */
export function changedFields(draft: ExtractionDraft, edits: DraftEdits): ExtractionField[] {
  return EXTRACTION_FIELD_OPTIONS.filter(
    (option) => edits[option.field].trim() !== originalFieldText(draft, option.field).trim(),
  ).map((option) => option.field);
}

export type CorrectionBuild =
  | { ok: true; corrected: CorrectedField[] }
  | { ok: false; errors: Partial<Record<ExtractionField, string>> };

/** Builds corrected_fields for POST /api/drafts/{id}/review. Only changed fields are sent. */
export function buildCorrections(draft: ExtractionDraft, edits: DraftEdits): CorrectionBuild {
  const errors: Partial<Record<ExtractionField, string>> = {};
  const corrected: CorrectedField[] = [];
  for (const option of changedFields(draft, edits).map((field) => EXTRACTION_FIELD_OPTIONS.find((item) => item.field === field)!)) {
    const parsed = parseFieldInput(option, edits[option.field]);
    if (parsed.ok) corrected.push({ field: option.field, value: parsed.value });
    else errors[option.field] = parsed.message;
  }
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, corrected };
}

/** Text shown for a value, using "desconhecido" for null, undefined or empty values. */
export function displayValue(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return UNKNOWN_LABEL;
  const text = String(value).trim();
  return text === "" ? UNKNOWN_LABEL : text;
}


