import { describe, expect, it } from "vitest";
import type { OperationFixture } from "../../../api/fixture-types";
import { operationFixtures } from "../../../api/fixtures.generated";
import { SCENARIOS } from "./scenarios";
import type { ApiPort, OverrideMap, RunContext } from "./types";

type FixtureWithErrors = OperationFixture & { errorExamples?: Record<string, unknown> };
type Call = [string, unknown[]];

/** Records every call. A response that is an Error is thrown instead of returned. */
function fakeApi(responses: Record<string, unknown> = {}): { api: ApiPort; calls: Call[] } {
  const calls: Call[] = [];
  const api = new Proxy(
    {},
    {
      get: (_target, name) => async (...args: unknown[]) => {
        const key = String(name);
        calls.push([key, args]);
        const value = responses[key];
        if (value instanceof Error) throw value;
        return value;
      },
    },
  ) as ApiPort;
  return { api, calls };
}

function scenarioNamed(id: string) {
  const scenario = SCENARIOS.find((item) => item.id === id);
  if (!scenario) throw new Error(`missing scenario ${id}`);
  return scenario;
}

function statusesSent(calls: Call[]): string[] {
  return calls
    .filter(([name]) => name === "updateCurrentRouteStatus")
    .map(([, args]) => (args[0] as { status: string }).status);
}

const EXPECTED_IDS = [
  "happy-delivery",
  "assistant-delivery",
  "route-conflict",
  "new-courier",
  "mission-reward",
  "assistant-guardrails",
  "earnings-error",
  "offline-courier",
  "write-recovery",
];

function allOverrides(): Array<[string, string, OverrideMap]> {
  return SCENARIOS.flatMap((scenario) => {
    const maps: Array<[string, string, OverrideMap]> = [];
    if (scenario.preset.overrides) maps.push([scenario.id, "preset", scenario.preset.overrides]);
    scenario.steps.forEach((step, index) => {
      if (step.overrides) maps.push([scenario.id, `step ${index + 1}`, step.overrides]);
    });
    return maps;
  });
}

describe("scenario catalog", () => {
  it("lists all nine scenarios in the proposal order", () => {
    expect(SCENARIOS.map((scenario) => scenario.id)).toEqual(EXPECTED_IDS);
  });

  it("gives every scenario a title, a description, modes, and at least one step", () => {
    for (const scenario of SCENARIOS) {
      expect(scenario.title.length).toBeGreaterThan(0);
      expect(scenario.description.length).toBeGreaterThan(0);
      expect(scenario.modes.length).toBeGreaterThan(0);
      expect(scenario.steps.length).toBeGreaterThan(0);
    }
  });

  it("marks write recovery as live only and requiring faultInjection", () => {
    const recovery = SCENARIOS.find((scenario) => scenario.id === "write-recovery");
    expect(recovery?.modes).toEqual(["live"]);
    expect(recovery?.requires).toBe("faultInjection");
  });

  it("keeps the assistant scenario steps in table order", () => {
    const assistant = SCENARIOS.find((scenario) => scenario.id === "assistant-delivery");
    expect(assistant?.steps.map((step) => step.screen)).toEqual(["/rotas", "/rota", "/rota", "/rota"]);
    expect(assistant?.steps.map((step) => step.caption)).toHaveLength(4);
  });
});

describe("live route handling", () => {
  it("runs every transition of the happy delivery after an accepted route", async () => {
    const { api, calls } = fakeApi({ acceptRoute: { id: "rt-2026-1210-0042", status: "ACCEPTED" } });
    const context: RunContext = {};
    for (const step of scenarioNamed("happy-delivery").steps) await step.run(api, context);
    expect(statusesSent(calls)).toEqual(["ARRIVED_STORE", "PICKED_UP", "DELIVERED"]);
  });

  it("skips the transitions the seeded route already passed", async () => {
    const { api, calls } = fakeApi({ acceptRoute: { id: "rt-2026-1210-0042", status: "PICKED_UP" } });
    const context: RunContext = {};
    for (const step of scenarioNamed("happy-delivery").steps) await step.run(api, context);
    expect(statusesSent(calls)).toEqual(["DELIVERED"]);
  });

  it("conflict step accepts route 0043 while 0042 is in progress, and expects 409", async () => {
    const conflict = Object.assign(new Error("Essa rota já foi pega."), { status: 409 });
    const { api, calls } = fakeApi({ acceptRoute: conflict });
    await scenarioNamed("route-conflict").steps[1].run(api, {});
    expect(calls.map(([, args]) => args[0])).toEqual(["rt-2026-1210-0043"]);
  });

  it("assistant question steps use the named examples so each reply differs in fixture mode", () => {
    const steps = scenarioNamed("assistant-delivery").steps;
    expect(steps[2].overrides).toEqual({ askRouteAssistantQuestion: "gateColor" });
    expect(steps[3].overrides).toEqual({ askRouteAssistantQuestion: "entryStreet" });
  });
});

describe("catalog integrity", () => {
  it("names only operations that the fixtures define", () => {
    for (const [, , map] of allOverrides()) {
      for (const operation of Object.keys(map)) {
        expect(operationFixtures[operation], `unknown operation ${operation}`).toBeDefined();
      }
    }
  });

  it("names only examples that exist in the fixture examples or error examples", () => {
    for (const [scenarioId, where, map] of allOverrides()) {
      for (const [operation, example] of Object.entries(map)) {
        const fixture = operationFixtures[operation] as FixtureWithErrors;
        const known = new Set([...Object.keys(fixture.examples), ...Object.keys(fixture.errorExamples ?? {})]);
        expect(known.has(example), `${scenarioId} ${where}: ${operation} -> ${example}`).toBe(true);
      }
    }
  });
});
