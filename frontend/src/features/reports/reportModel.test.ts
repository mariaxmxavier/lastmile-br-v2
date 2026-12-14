import { describe, expect, it } from "vitest";
import type { ExtractionDraft } from "../../api/v2/types";
import {
  EXTRACTION_FIELD_OPTIONS,
  REPORT_TEXT_MAX,
  buildCorrections,
  changedFields,
  displayValue,
  initialEdits,
  kindLabel,
  normalizeReportText,
  normalizeSourceDate,
  parseFieldInput,
} from "./reportModel";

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

describe("report text and date normalization", () => {
  it("trims report text and rejects empty input", () => {
    expect(normalizeReportText("  Entrei pela lateral.  ")).toEqual({ ok: true, text: "Entrei pela lateral." });
    expect(normalizeReportText("   ")).toEqual({ ok: false, message: "Escreva o relato antes de salvar." });
  });

  it("rejects text longer than the API limit", () => {
    const result = normalizeReportText("a".repeat(REPORT_TEXT_MAX + 1));
    expect(result.ok).toBe(false);
  });

  it("maps an empty source date to null, not to a guess", () => {
    expect(normalizeSourceDate("")).toBeNull();
    expect(normalizeSourceDate(" 2026-11-01 ")).toBe("2026-11-01");
  });

  it("labels the four report kinds in pt-BR and unknown kinds as desconhecido", () => {
    expect(kindLabel("entrance")).toBe("Entrada");
    expect(kindLabel("payment")).toBe("Pagamento");
    expect(kindLabel(null)).toBe("desconhecido");
  });
});

describe("draft edits", () => {
  it("prefills from candidate fields and leaves unsuggested fields empty", () => {
    const edits = initialEdits(draft());
    expect(edits.entrance).toBe("lateral");
    expect(edits.wait_minutes).toBe("");
    expect(edits.incident).toBe("");
  });

  it("parses integer wait minutes and treats blank input as unknown", () => {
    const wait = EXTRACTION_FIELD_OPTIONS.find((option) => option.field === "wait_minutes")!;
    expect(parseFieldInput(wait, "15")).toEqual({ ok: true, value: 15 });
    expect(parseFieldInput(wait, "  ")).toEqual({ ok: true, value: null });
    expect(parseFieldInput(wait, "quinze").ok).toBe(false);
    expect(parseFieldInput(wait, "-3").ok).toBe(false);
  });

  it("reports only changed fields", () => {
    const current = draft();
    const edits = { ...initialEdits(current), incident: "portão fechado" };
    expect(changedFields(current, edits)).toEqual(["incident"]);
    expect(changedFields(current, initialEdits(current))).toEqual([]);
  });

  it("builds corrected_fields with typed values, and null for a cleared field", () => {
    const current = draft();
    const edits = { ...initialEdits(current), entrance: "", wait_minutes: "10" };
    expect(buildCorrections(current, edits)).toEqual({
      ok: true,
      corrected: [
        { field: "entrance", value: null },
        { field: "wait_minutes", value: 10 },
      ],
    });
  });

  it("returns field errors instead of a partial correction", () => {
    const current = draft();
    const edits = { ...initialEdits(current), wait_minutes: "dez" };
    const built = buildCorrections(current, edits);
    expect(built.ok).toBe(false);
    if (!built.ok) expect(Object.keys(built.errors)).toEqual(["wait_minutes"]);
  });
});

describe("display values", () => {
  it("shows null, undefined and blank as desconhecido", () => {
    expect(displayValue(null)).toBe("desconhecido");
    expect(displayValue(undefined)).toBe("desconhecido");
    expect(displayValue("  ")).toBe("desconhecido");
    expect(displayValue(0)).toBe("0");
  });
});
