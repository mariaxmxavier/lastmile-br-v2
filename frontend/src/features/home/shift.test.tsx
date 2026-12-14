import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiV2Error, type EarningsComparison, type ScenarioState, type SimulatedRewardDetail } from "../../api/v2";

const { v2 } = vi.hoisted(() => ({
  v2: {
    getScenario: vi.fn(),
    getEarningsComparison: vi.fn(),
    getSimulatedRewards: vi.fn(),
  },
}));

vi.mock("../../api/v2/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/v2/client")>()),
  ...v2,
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { ScenarioProvider } from "../scenario";
import { ShiftSection } from "./ShiftSection";
import { claimLabel, formatMoneyValue, formatShiftPeriod, formatWorkingTime, unmeasuredLabel } from "./shiftFormat";

const NONE = { rewards: false, reward_tiers: false, cross_platform_earnings_comparison: false, collaborative_reports: false, assisted_extraction: false };
const ALL = { rewards: true, reward_tiers: true, cross_platform_earnings_comparison: true, collaborative_reports: true, assisted_extraction: true };

function scenario(id: "S01" | "S05"): ScenarioState {
  return {
    scenario_id: id,
    dataset_version: "1.0.0",
    operation: id === "S05" ? "conventional_ifood_with_lastmile" : "conventional_ifood",
    purpose: "Functional testing with synthetic inputs; no business impact is assumed.",
    features: id === "S05" ? ALL : NONE,
    available_scenarios: ["S01", "S05"],
    provenance: "synthetic",
  };
}

const COMPARISON: EarningsComparison = {
  scenario_id: "S05",
  courier_id: "COU001",
  time_slot: "day",
  dataset_version: "1.0.0",
  comparison_basis: {
    label: "Valor por hora trabalhada (base equivalente)",
    formula: "total * 60 / working_time_min",
    provenance: "derived",
  },
  platforms: [
    {
      platform: "ifood",
      label: "iFood",
      provenance: "synthetic",
      claim_status: "synthetic_recorded",
      source: { dataset: "courier-activity/deliveries.csv", record_ids: ["DEL001"] },
      coverage: {
        time_slot: "day",
        working_time_min: 200,
        period_start: "2026-11-01T10:00:00",
        period_end: "2026-11-01T13:20:00",
        delivery_count: 10,
        observation_count: 0,
      },
      delivery_payment_total: { amount: "91.84", currency: "BRL" },
      per_hour: { amount: "27.55", currency: "BRL", provenance: "derived" },
    },
    {
      platform: "fictional_platform_a",
      label: "Plataforma A (fictícia)",
      provenance: "synthetic",
      claim_status: "synthetic_reported",
      source: { dataset: "courier-activity/platform-observations.csv", record_ids: ["OBS0011"] },
      coverage: {
        time_slot: "day",
        working_time_min: 20,
        period_start: null,
        period_end: null,
        delivery_count: null,
        observation_count: 1,
      },
      delivery_payment_total: { amount: "7.81", currency: "BRL" },
      per_hour: { amount: "23.43", currency: "BRL", provenance: "derived" },
    },
  ],
  status: "complete",
  unmeasured: ["contribution_margin", "incremental_orders", "retention_d30"],
  disclaimer: "Dados sintéticos para teste funcional. Não representa ganhos reais.",
};

const REWARDS: SimulatedRewardDetail = {
  scenario_id: "S05",
  courier_id: "COU001",
  rule: {
    rule_version: "experimental-v1",
    label: "Regra experimental de recompensa simulada",
    eligibility: "Todas as entregas sintéticas são elegíveis neste exercício funcional.",
    payment_authorization: false,
    provenance: "synthetic",
  },
  tier: {
    tier: "silver",
    label: "Silver",
    amount_per_delivery: { amount: "0.50", currency: "BRL" },
    assignment: "Atribuição cíclica por índice do entregador.",
    provenance: "synthetic",
  },
  conventional_delivery_payment: {
    label: "Pagamento de entrega convencional (iFood)",
    total: { amount: "91.84", currency: "BRL" },
    delivery_count: 10,
    provenance: "synthetic",
    is_simulated: false,
  },
  simulated_reward: {
    label: "Recompensa simulada",
    total: { amount: "5.00", currency: "BRL" },
    eligible_delivery_count: 10,
    status: "simulated",
    provenance: "synthetic",
    is_simulated: true,
  },
  deliveries: [],
  totals: {
    conventional_payment: { amount: "91.84", currency: "BRL" },
    simulated_reward: { amount: "5.00", currency: "BRL", is_simulated: true },
  },
};

function renderShift() {
  return render(
    <ScenarioProvider>
      <ShiftSection />
    </ScenarioProvider>,
  );
}

beforeEach(() => {
  v2.getEarningsComparison.mockResolvedValue(COMPARISON);
  v2.getSimulatedRewards.mockResolvedValue(REWARDS);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("shift formatting", () => {
  it("formats working time in hours and minutes", () => {
    expect(formatWorkingTime(200)).toBe("3 h 20 min");
    expect(formatWorkingTime(60)).toBe("1 h");
    expect(formatWorkingTime(45)).toBe("45 min");
  });

  it("reads the local wall time as written and returns null for unknown bounds", () => {
    expect(formatShiftPeriod("2026-11-01T10:00:00", "2026-11-01T13:20:00")).toBe("01/11, 10:00 – 13:20");
    expect(formatShiftPeriod(null, "2026-11-01T13:20:00")).toBeNull();
  });

  it("formats money from the API string and shows unknown as a dash", () => {
    expect(formatMoneyValue({ amount: "91.84", currency: "BRL" })).toBe("R$ 91,84");
    expect(formatMoneyValue(null)).toBe("—");
  });

  it("labels claims and unmeasured outcomes in pt-BR", () => {
    expect(claimLabel("synthetic_reported")).toBe("declarado (sintético)");
    expect(unmeasuredLabel("retention_d30")).toBe("retenção em 30 dias");
  });
});

describe("Seu turno on Início", () => {
  it("makes no LastMile request in S01 and shows no capability block", async () => {
    v2.getScenario.mockResolvedValue(scenario("S01"));
    renderShift();

    expect(await screen.findByText("Detalhes do turno indisponíveis neste cenário.")).toBeTruthy();
    expect(v2.getEarningsComparison).not.toHaveBeenCalled();
    expect(v2.getSimulatedRewards).not.toHaveBeenCalled();
    expect(screen.queryByText(/Recompensa simulada/)).toBeNull();
    expect(screen.queryByText(/Não medido/)).toBeNull();
  });

  it("shows the S05 shift with coverage, both platforms, and the unmeasured outcomes", async () => {
    v2.getScenario.mockResolvedValue(scenario("S05"));
    renderShift();

    expect(await screen.findByText("01/11, 10:00 – 13:20")).toBeTruthy();
    expect(screen.getByText("3 h 20 min")).toBeTruthy();
    // The conventional total appears in the comparison and in the reward block.
    expect(screen.getAllByText("R$ 91,84", { exact: false }).length).toBeGreaterThan(0);
    expect(screen.getByText("Plataforma A (fictícia)", { exact: false })).toBeTruthy();
    expect(
      screen.getByText("Não medido: margem de contribuição, pedidos incrementais, retenção em 30 dias.", { exact: false }),
    ).toBeTruthy();
    expect(v2.getEarningsComparison).toHaveBeenCalledWith("COU001", "day");
  });

  it("keeps the simulated reward separate from the conventional payment", async () => {
    v2.getScenario.mockResolvedValue(scenario("S05"));
    renderShift();

    expect(await screen.findByText("R$ 5,00")).toBeTruthy();
    expect(screen.getByText("simulado")).toBeTruthy();
    expect(screen.getByText(/Silver:/)).toBeTruthy();
    expect(screen.getByText(/Todas as entregas sintéticas são elegíveis/)).toBeTruthy();
    expect(screen.getByText(/não é pagamento nem autorização de pagamento/)).toBeTruthy();
  });

  it("shows the incomplete-comparison reasons instead of a partial comparison", async () => {
    v2.getScenario.mockResolvedValue(scenario("S05"));
    v2.getEarningsComparison.mockRejectedValue(
      new ApiV2Error(422, { message: "Dados insuficientes para comparar ganhos neste turno.", missing: [{ platform: "fictional_platform_b", reason: "Sem observação com tempo trabalhado para o turno day." }] }, "Dados insuficientes para comparar ganhos neste turno."),
    );
    renderShift();

    expect(await screen.findByText("Dados insuficientes para comparar ganhos neste turno.")).toBeTruthy();
    expect(screen.getByText("Sem observação com tempo trabalhado para o turno day.")).toBeTruthy();
    expect(screen.queryByText("Período")).toBeNull();
  });

  it("shows an alert when the API cannot be reached for the scenario", async () => {
    v2.getScenario.mockRejectedValue(new TypeError("Failed to fetch"));
    renderShift();

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByText(/Turno indisponível/)).toBeTruthy();
    expect(v2.getEarningsComparison).not.toHaveBeenCalled();
  });
});
