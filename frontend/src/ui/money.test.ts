import { describe, expect, it } from "vitest";
import { formatBRL } from "./formatMoney";

describe("formatBRL", () => {
  it("formats 1000 as pt-BR BRL with two decimals", () => {
    expect(formatBRL(1000)).toBe("R$ 1.000,00");
  });
});
