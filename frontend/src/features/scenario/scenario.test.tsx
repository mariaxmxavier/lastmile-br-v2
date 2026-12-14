import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ScenarioState } from "../../api/v2";

const { v2 } = vi.hoisted(() => ({
  v2: {
    getScenario: vi.fn(),
    setScenario: vi.fn(),
    resetDemo: vi.fn(),
  },
}));

vi.mock("../../api/v2/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/v2/client")>()),
  ...v2,
}));

import { FEATURE_KEYS, NO_FEATURES, enabledFeatureKeys, isFeatureEnabled } from "./model";
import { ScenarioProvider, useScenario } from "./ScenarioContext";
import { ScenarioSwitcher } from "./ScenarioSwitcher";

const S01: ScenarioState = {
  scenario_id: "S01",
  dataset_version: "1.0.0",
  operation: "conventional_ifood",
  purpose: "Functional testing with synthetic inputs; no business impact is assumed.",
  features: { ...NO_FEATURES },
  available_scenarios: ["S01", "S05"],
  provenance: "synthetic",
};

const S05: ScenarioState = {
  ...S01,
  scenario_id: "S05",
  operation: "conventional_ifood_with_lastmile",
  features: {
    rewards: true,
    reward_tiers: true,
    cross_platform_earnings_comparison: true,
    collaborative_reports: true,
    assisted_extraction: true,
  },
};

const RESET = {
  status: "reset" as const,
  scenario_id: "S01" as const,
  counts: { couriers: 20, sessions: 20, deliveries: 200, destinations: 30, entrances: 30, rewards: 200 },
};

beforeEach(() => {
  v2.getScenario.mockResolvedValue(S01);
  v2.setScenario.mockResolvedValue(S05);
  v2.resetDemo.mockResolvedValue(RESET);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("scenario rules", () => {
  it("treats every feature as disabled when nothing is known", () => {
    expect(enabledFeatureKeys(NO_FEATURES)).toEqual([]);
    expect(FEATURE_KEYS).toHaveLength(5);
  });

  it("reads the five capability flags of S05", () => {
    expect(enabledFeatureKeys(S05.features)).toEqual(FEATURE_KEYS);
    expect(isFeatureEnabled(S01.features, "rewards")).toBe(false);
  });
});

function Probe() {
  const { isEnabled, status } = useScenario();
  return <p>{`${status}:${String(isEnabled("rewards"))}`}</p>;
}

describe("ScenarioProvider", () => {
  it("reads the scenario on mount and shows S01 with no LastMile capability", async () => {
    render(
      <ScenarioProvider>
        <ScenarioSwitcher />
      </ScenarioProvider>,
    );

    expect(await screen.findByText("Nenhum recurso LastMile neste cenário.")).toBeTruthy();
    expect(screen.getByRole("button", { name: /S01/ }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: /S05/ }).getAttribute("aria-pressed")).toBe("false");
    expect(v2.getScenario).toHaveBeenCalledTimes(1);
  });

  it("switches to S05 and lists the five active capabilities", async () => {
    render(
      <ScenarioProvider>
        <ScenarioSwitcher />
      </ScenarioProvider>,
    );
    await screen.findByText("Nenhum recurso LastMile neste cenário.");

    fireEvent.click(screen.getByRole("button", { name: /S05/ }));

    expect(await screen.findByText(/Recursos ativos: Recompensas simuladas/)).toBeTruthy();
    expect(v2.setScenario).toHaveBeenCalledWith("S05");
    expect(screen.getByRole("button", { name: /S05/ }).getAttribute("aria-pressed")).toBe("true");
  });

  it("resets the demo, then re-reads the scenario and shows the reset counts", async () => {
    render(
      <ScenarioProvider>
        <ScenarioSwitcher />
      </ScenarioProvider>,
    );
    await screen.findByText("Nenhum recurso LastMile neste cenário.");

    fireEvent.click(screen.getByRole("button", { name: "Reiniciar dados" }));

    expect(await screen.findByText(/Dados reiniciados: 20 entregadores, 200 entregas/)).toBeTruthy();
    expect(v2.resetDemo).toHaveBeenCalledTimes(1);
    expect(v2.getScenario).toHaveBeenCalledTimes(2);
  });

  it("shows a pt-BR message when the API cannot be reached and fails closed", async () => {
    v2.getScenario.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    render(
      <ScenarioProvider>
        <ScenarioSwitcher />
        <Probe />
      </ScenarioProvider>,
    );

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/Não foi possível conectar à API da demonstração/);
    expect(screen.getByText("error:false")).toBeTruthy();
  });

  it("exposes disabled features outside a provider", () => {
    render(<Probe />);
    expect(screen.getByText("idle:false")).toBeTruthy();
  });
});
