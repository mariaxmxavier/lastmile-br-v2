import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiV2Error,
  getEarningsComparison,
  getRewardTiers,
  getScenario,
  getSimulatedRewards,
} from "../../api/v2/client";
import type {
  EarningsComparison,
  RewardTiersResponse,
  ScenarioState,
  SimulatedRewardDetail,
} from "../../api/v2/types";
import { EarningsScreen } from "./EarningsScreen";
import {
  coverageLabel,
  deliveryRewardRows,
  formatDateTime,
  formatMoney,
  hasLastMileFeatures,
  platformViews,
  rewardTotals,
  tierViews,
  unmeasuredLabels,
  verificationSummary,
} from "./model";
import { loadSection } from "./useEarnings";

vi.mock("../../api/v2/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/v2/client")>();
  return {
    ...actual,
    getScenario: vi.fn(),
    getEarningsComparison: vi.fn(),
    getSimulatedRewards: vi.fn(),
    getRewardTiers: vi.fn(),
  };
});

// ---- Fixtures: values from data/dataset (COU001, S05) as documented in docs/api/contract.md ----

const S05: ScenarioState = {
  scenario_id: "S05",
  dataset_version: "1.0.0",
  operation: "conventional_ifood_with_lastmile",
  purpose: "Functional testing with synthetic inputs; no business impact is assumed.",
  features: {
    rewards: true,
    reward_tiers: true,
    cross_platform_earnings_comparison: true,
    collaborative_reports: true,
    assisted_extraction: true,
  },
  available_scenarios: ["S01", "S05"],
  provenance: "synthetic",
};

const S01: ScenarioState = {
  ...S05,
  scenario_id: "S01",
  operation: "conventional_ifood",
  features: {
    rewards: false,
    reward_tiers: false,
    cross_platform_earnings_comparison: false,
    collaborative_reports: false,
    assisted_extraction: false,
  },
};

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
      source: { dataset: "courier-activity/deliveries.csv", record_ids: ["DEL001", "DEL002"] },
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
    total: { amount: "18.03", currency: "BRL" },
    delivery_count: 2,
    provenance: "synthetic",
    is_simulated: false,
  },
  simulated_reward: {
    label: "Recompensa simulada",
    total: { amount: "1.00", currency: "BRL" },
    eligible_delivery_count: 2,
    status: "simulated",
    provenance: "synthetic",
    is_simulated: true,
  },
  deliveries: [
    {
      delivery_id: "DEL001",
      destination_id: "DST001",
      completed_at: "2026-11-01T10:15:00",
      conventional_payment: { amount: "8.47", currency: "BRL" },
      simulated_reward: {
        eligible: true,
        tier: "silver",
        amount: { amount: "0.50", currency: "BRL" },
        rule_version: "experimental-v1",
        provenance: "synthetic",
        is_simulated: true,
      },
    },
    {
      delivery_id: "DEL002",
      destination_id: "DST002",
      completed_at: "2026-11-01T10:35:00",
      conventional_payment: { amount: "9.56", currency: "BRL" },
      simulated_reward: {
        eligible: true,
        tier: "silver",
        amount: { amount: "0.50", currency: "BRL" },
        rule_version: "experimental-v1",
        provenance: "synthetic",
        is_simulated: true,
      },
    },
  ],
  totals: {
    conventional_payment: { amount: "18.03", currency: "BRL" },
    simulated_reward: { amount: "1.00", currency: "BRL", is_simulated: true },
  },
};

const TIERS: RewardTiersResponse = {
  rule_version: "experimental-v1",
  tiers: [
    {
      tier: "silver",
      label: "Silver",
      amount_per_delivery: { amount: "0.50", currency: "BRL" },
      criteria: { assignment: "Atribuição cíclica por índice do entregador (1 → Silver, 2 → Gold, 3 → Platinum, repete).", performance_threshold: null },
      provenance: "synthetic",
      source: "data/dataset/scenarios/S05.json#experimental_reward_rules",
    },
    {
      tier: "gold",
      label: "Gold",
      amount_per_delivery: { amount: "1.00", currency: "BRL" },
      criteria: { assignment: "Atribuição cíclica por índice do entregador (1 → Silver, 2 → Gold, 3 → Platinum, repete).", performance_threshold: null },
      provenance: "synthetic",
      source: "data/dataset/scenarios/S05.json#experimental_reward_rules",
    },
    {
      tier: "platinum",
      label: "Platinum",
      amount_per_delivery: { amount: "1.50", currency: "BRL" },
      criteria: { assignment: "Atribuição cíclica por índice do entregador (1 → Silver, 2 → Gold, 3 → Platinum, repete).", performance_threshold: null },
      provenance: "synthetic",
      source: "data/dataset/scenarios/S05.json#experimental_reward_rules",
    },
  ],
};

const mocked = {
  scenario: vi.mocked(getScenario),
  comparison: vi.mocked(getEarningsComparison),
  rewards: vi.mocked(getSimulatedRewards),
  tiers: vi.mocked(getRewardTiers),
};

function useS05Fixtures() {
  mocked.scenario.mockResolvedValue(S05);
  mocked.comparison.mockResolvedValue(COMPARISON);
  mocked.rewards.mockResolvedValue(REWARDS);
  mocked.tiers.mockResolvedValue(TIERS);
}

beforeEach(() => {
  mocked.scenario.mockReset();
  mocked.comparison.mockReset();
  mocked.rewards.mockReset();
  mocked.tiers.mockReset();
  useS05Fixtures();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// ---- Model -----------------------------------------------------------------

describe("earnings model", () => {
  it("formats money in pt-BR and keeps unknown money as Indisponível", () => {
    expect(formatMoney({ amount: "1000.00", currency: "BRL" })).toBe("R$ 1.000,00");
    expect(formatMoney({ amount: "0.10", currency: "BRL" })).toBe("R$ 0,10");
    expect(formatMoney(null)).toBe("Indisponível");
  });

  it("formats dataset timestamps without a timezone shift", () => {
    expect(formatDateTime("2026-11-01T10:15:00")).toBe("01/11 10:15");
    expect(formatDateTime(null)).toBeNull();
  });

  it("labels delivery coverage and observation coverage differently", () => {
    const [ifood, platformA] = COMPARISON.platforms;
    expect(coverageLabel(ifood)).toBe("10 entregas · 200 min trabalhados · 01/11 10:00 a 13:20");
    expect(coverageLabel(platformA)).toBe("1 observação · 20 min trabalhados · sem horário no dataset");
  });

  it("maps claim status to declared or recorded and keeps the derived per-hour value", () => {
    const [ifood, platformA] = platformViews(COMPARISON);
    expect(ifood.claim).toBe("Registrado");
    expect(platformA.claim).toBe("Declarado");
    expect(ifood.perHour).toBe("R$ 27,55");
    expect(platformA.total).toBe("R$ 7,81");
    expect(ifood.source).toBe("Fonte: deliveries.csv · DEL001, DEL002");
  });

  it("counts verified values from provenance rather than assuming none", () => {
    expect(verificationSummary(COMPARISON)).toBe("0 de 2 valores verificados");
    const verified = { ...COMPARISON, platforms: [{ ...COMPARISON.platforms[0], provenance: "verified" as const }] };
    expect(verificationSummary(verified as unknown as EarningsComparison)).toBe("1 de 1 valores verificados");
  });

  it("translates unmeasured outcomes and keeps unknown keys as-is", () => {
    expect(unmeasuredLabels(COMPARISON.unmeasured)).toEqual(["Margem de contribuição", "Pedidos incrementais", "Retenção D30"]);
    expect(unmeasuredLabels(["something_new"])).toEqual(["something_new"]);
  });

  it("keeps conventional payment and simulated reward as separate totals", () => {
    const totals = rewardTotals(REWARDS);
    expect(totals.conventional).toBe("R$ 18,03");
    expect(totals.simulated).toBe("R$ 1,00");
    expect(totals.conventionalCount).toBe(2);
    expect(totals.eligibleCount).toBe(2);
  });

  it("gives each delivery its tier, rule, and amounts, and shows ineligible rows without a reward", () => {
    const ineligible = structuredClone(REWARDS);
    ineligible.deliveries[1].simulated_reward = {
      ...ineligible.deliveries[1].simulated_reward,
      eligible: false,
      tier: null,
      amount: null,
    };
    const rows = deliveryRewardRows(ineligible);
    expect(rows[0]).toMatchObject({ deliveryId: "DEL001", tier: "silver", tierLabel: "Prata", reward: "R$ 0,50", ruleVersion: "experimental-v1" });
    expect(rows[1]).toMatchObject({ tier: null, tierLabel: null, reward: "Sem recompensa", eligible: false });
  });

  it("builds tier badges with Prata, Ouro, Platina and marks the current tier", () => {
    const views = tierViews(TIERS, "gold");
    expect(views.map((view) => view.label)).toEqual(["Prata", "Ouro", "Platina"]);
    expect(views.map((view) => view.amount)).toEqual(["R$ 0,50 por entrega", "R$ 1,00 por entrega", "R$ 1,50 por entrega"]);
    expect(views.map((view) => view.current)).toEqual([false, true, false]);
    expect(views[0].threshold).toBe("Sem limite de desempenho definido no dataset.");
  });

  it("enables LastMile parts only when a scenario feature is on", () => {
    expect(hasLastMileFeatures(S05)).toBe(true);
    expect(hasLastMileFeatures(S01)).toBe(false);
  });
});

describe("section loading", () => {
  it("does not call a disabled feature", async () => {
    const load = vi.fn();
    await expect(loadSection(false, load)).resolves.toEqual({ status: "off" });
    expect(load).not.toHaveBeenCalled();
  });

  it("keeps the missing inputs of an incomplete 422 comparison", async () => {
    const error = new ApiV2Error(422, { message: "Dados insuficientes para comparar ganhos neste turno.", missing: [{ platform: "fictional_platform_b", reason: "Sem observação." }] }, "x");
    const result = await loadSection(true, () => Promise.reject(error));
    expect(result).toEqual({
      status: "incomplete",
      detail: { message: "Dados insuficientes para comparar ganhos neste turno.", missing: [{ platform: "fictional_platform_b", reason: "Sem observação." }] },
    });
  });

  it("reports any other failure as an error section", async () => {
    await expect(loadSection(true, () => Promise.reject(new Error("offline")))).resolves.toEqual({ status: "error" });
  });
});

// ---- Screen ----------------------------------------------------------------

describe("Ganhos screen on S05", () => {
  it("shows the comparison with source, coverage, declared vs recorded, and the unmeasured outcomes", async () => {
    render(<EarningsScreen />);
    const region = await screen.findByRole("region", { name: "Comparação entre plataformas" });

    expect(mocked.comparison).toHaveBeenCalledWith("COU001", "day");
    const platforms = within(region).getAllByTestId("comparison-platform");
    expect(platforms).toHaveLength(2);
    expect(within(platforms[0]).getByText("Registrado")).toBeTruthy();
    expect(within(platforms[1]).getByText("Declarado")).toBeTruthy();
    expect(within(platforms[0]).getByText("R$ 91,84")).toBeTruthy();
    expect(within(platforms[0]).getByText("R$ 27,55")).toBeTruthy();
    expect(within(platforms[1]).getByText("Plataforma A (fictícia)")).toBeTruthy();
    expect(within(platforms[0]).getByText("10 entregas · 200 min trabalhados · 01/11 10:00 a 13:20")).toBeTruthy();
    expect(within(region).getByText(/0 de 2 valores verificados/)).toBeTruthy();
    expect(within(region).getByText("Não medido: Margem de contribuição, Pedidos incrementais, Retenção D30.")).toBeTruthy();
  });

  it("shows conventional payment and simulated reward as separate figures, never combined", async () => {
    render(<EarningsScreen />);
    const region = await screen.findByRole("region", { name: "Recompensas simuladas" });

    expect(within(region).getByText("Pagamento de entrega convencional (iFood)")).toBeTruthy();
    expect(within(region).getByText("R$ 18,03")).toBeTruthy();
    expect(within(region).getByText("R$ 1,00")).toBeTruthy();
    expect(within(region).getByText("Regra experimental de recompensa simulada.", { exact: false })).toBeTruthy();
    expect(within(region).getByText("Sem autorização de pagamento", { exact: false })).toBeTruthy();
    expect(screen.queryByText("R$ 19,03")).toBeNull();
  });

  it("lists each delivery with its rule, tier, and both amounts", async () => {
    render(<EarningsScreen />);
    const rows = await screen.findAllByTestId("reward-delivery");
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByText("DEL001 · DST001")).toBeTruthy();
    expect(within(rows[0]).getByText("R$ 8,47")).toBeTruthy();
    expect(within(rows[0]).getByText(/Recompensa simulada R\$ 0,50 · Regra experimental-v1/)).toBeTruthy();
    expect(within(rows[0]).getByText("Prata")).toBeTruthy();
  });

  it("shows the tier criteria for Prata, Ouro, and Platina and marks the courier's tier", async () => {
    render(<EarningsScreen />);
    const criteria = await screen.findAllByTestId("tier-criteria");
    expect(criteria).toHaveLength(3);
    expect(within(criteria[0]).getByText("Prata")).toBeTruthy();
    expect(within(criteria[0]).getByText("Nível atual")).toBeTruthy();
    expect(within(criteria[1]).queryByText("Nível atual")).toBeNull();
    expect(within(criteria[1]).getByText("Ouro")).toBeTruthy();
    expect(within(criteria[2]).getByText("R$ 1,50 por entrega")).toBeTruthy();
    expect(within(criteria[2]).getByText("Sem limite de desempenho definido no dataset.")).toBeTruthy();
  });
});

describe("Ganhos screen on S01", () => {
  it("hides every LastMile part and does not request those endpoints", async () => {
    mocked.scenario.mockResolvedValue(S01);
    render(<EarningsScreen />);

    await screen.findByText("Este cenário não inclui comparação de ganhos nem recompensas simuladas.");
    expect(screen.getByText("Cenário S01")).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Comparação entre plataformas" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Recompensas simuladas" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Níveis de recompensa" })).toBeNull();
    expect(mocked.comparison).not.toHaveBeenCalled();
    expect(mocked.rewards).not.toHaveBeenCalled();
    expect(mocked.tiers).not.toHaveBeenCalled();
  });
});

describe("Ganhos screen failures", () => {
  it("explains an incomplete comparison with the missing platform", async () => {
    mocked.comparison.mockRejectedValue(
      new ApiV2Error(
        422,
        { message: "Dados insuficientes para comparar ganhos neste turno.", missing: [{ platform: "fictional_platform_b", reason: "Sem observação com tempo trabalhado para o turno day." }] },
        "incomplete",
      ),
    );
    render(<EarningsScreen />);
    await screen.findByText("Dados insuficientes para comparar ganhos neste turno.");
    expect(screen.getByText("fictional_platform_b: Sem observação com tempo trabalhado para o turno day.")).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Comparação entre plataformas" })).toBeNull();
    expect(screen.getByRole("region", { name: "Recompensas simuladas" })).toBeTruthy();
  });

  it("reloads the whole screen when the user retries a failed comparison", async () => {
    mocked.comparison.mockRejectedValueOnce(new Error("offline")).mockResolvedValue(COMPARISON);
    render(<EarningsScreen />);

    const retry = await screen.findByRole("button", { name: "Tentar de novo" });
    expect(screen.getByText("Não deu pra carregar a comparação.")).toBeTruthy();
    await act(async () => {
      fireEvent.click(retry);
    });

    await screen.findByRole("region", { name: "Comparação entre plataformas" });
    expect(mocked.comparison).toHaveBeenCalledTimes(2);
    expect(mocked.scenario).toHaveBeenCalledTimes(2);
  });

  it("offers a retry when the scenario cannot be loaded, then recovers", async () => {
    mocked.scenario.mockRejectedValueOnce(new Error("offline")).mockResolvedValue(S05);
    render(<EarningsScreen />);

    const retry = await screen.findByRole("button", { name: "Tentar de novo" });
    await act(async () => {
      fireEvent.click(retry);
    });

    await screen.findByText("Cenário S05");
    await screen.findByRole("region", { name: "Recompensas simuladas" });
  });
});

describe("market context and tier criteria", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("parses market evidence and keeps unknown values null", async () => {
    const { parseMarketEvidence } = await import("./marketEvidence");
    const items = parseMarketEvidence({
      items: [{ evidence_id: "EV001", source_id: "S", description: "Distância mediana", value: "", unit: "km", period: "2026-11", scope: "", provenance: "real_aggregate", verification_state: "reported_by_source" }],
    });
    expect(items[0].value).toBeNull();
    expect(items[0].scope).toBeNull();
    expect(parseMarketEvidence("nope")).toEqual([]);
  });

  it("treats a missing endpoint as absent and renders nothing", async () => {
    const { loadMarketEvidence } = await import("./marketEvidence");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 404, json: async () => ({}) }));
    expect(await loadMarketEvidence()).toEqual({ status: "absent" });
    const { MarketContext } = await import("./MarketContext");
    const { container } = render(<MarketContext />);
    await act(async () => {});
    expect(container.innerHTML).toBe("");
  });

  it("shows source and provenance when evidence is present", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [{ evidence_id: "EV001", source_id: "Q11.2-minimal-data:DS01", description: "Distância mediana", value: 2.8, unit: "km", period: "2026-11", provenance: "real_aggregate", verification_state: "reported_by_source" }],
      }),
    );
    const { MarketContext } = await import("./MarketContext");
    render(<MarketContext />);
    expect(await screen.findByText("Contexto de mercado")).toBeTruthy();
    expect(screen.getByText(/Q11.2-minimal-data:DS01/)).toBeTruthy();
    expect(screen.getByText(/Agregado real de mercado/)).toBeTruthy();
  });
});
