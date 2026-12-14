import { describe, expect, it } from "vitest";
import {
  destinationTypeLabel,
  evidenceLabel,
  formatSourceDate,
  provenanceLabel,
  redactionSummary,
} from "./routeAssistantModel";

describe("route assistant presentation helpers", () => {
  it("formats ISO source dates as pt-BR dates", () => {
    expect(formatSourceDate("2026-11-01")).toBe("01/11/2026");
  });

  it("keeps a missing or malformed source date unknown", () => {
    expect(formatSourceDate(null)).toBe("Data desconhecida");
    expect(formatSourceDate("ontem")).toBe("Data desconhecida");
  });

  it("names delivery evidence by its record id", () => {
    expect(evidenceLabel({ type: "delivery", id: "DEL001" })).toBe("Entrega DEL001");
  });

  it("labels provenance and destination type in pt-BR", () => {
    expect(provenanceLabel("reported")).toBe("relato");
    expect(provenanceLabel("synthetic")).toBe("sintético");
    expect(destinationTypeLabel("residential")).toBe("residencial");
    expect(destinationTypeLabel(null)).toBe("desconhecido");
  });

  it("summarises redactions and returns null when nothing was removed", () => {
    expect(redactionSummary([])).toBeNull();
    expect(
      redactionSummary([
        { kind: "access_code", count: 1 },
        { kind: "personal_data", count: 2 },
      ]),
    ).toBe("Dados removidos da orientação: 1 código de acesso, 2 dado pessoal.");
  });
});
