import { describe, expect, it, vi } from "vitest";
import type { ApiPort, ConsoleMode, OverrideMap, Scenario } from "./types";
import { availability, createRunner } from "./runner";
import { SCENARIOS } from "./scenarios";

type Log = string[];

/** Fake API port. Every method logs its name and resolves with undefined unless overridden. */
function fakeApi(log: Log, overrides: Partial<Record<keyof ApiPort, (...args: unknown[]) => Promise<unknown>>> = {}) {
  const names = [
    "getMe",
    "setAvailability",
    "listAvailableRoutes",
    "acceptRoute",
    "getCurrentRoute",
    "updateCurrentRouteStatus",
    "getEarnings",
    "startRouteAssistantBriefing",
    "askRouteAssistantQuestion",
    "sendAssistantMessage",
    "listMissions",
    "claimMission",
  ] as const;
  const api: Record<string, unknown> = {};
  for (const name of names) {
    api[name] = vi.fn(async (..._args: unknown[]) => {
      log.push(name);
      const custom = overrides[name];
      return custom ? custom(..._args) : undefined;
    });
  }
  return api as unknown as ApiPort & Record<string, ReturnType<typeof vi.fn>>;
}

function scenario(id: string): Scenario {
  const found = SCENARIOS.find((item) => item.id === id);
  if (!found) throw new Error(`missing scenario ${id}`);
  return found;
}

function setup(options: { mode?: ConsoleMode; capabilities?: string[]; api?: ReturnType<typeof fakeApi>; log?: Log } = {}) {
  const log: Log = options.log ?? [];
  const api = options.api ?? fakeApi(log);
  const navigated: string[] = [];
  const applied: OverrideMap[] = [];
  const runner = createRunner({
    api,
    navigate: (path) => {
      navigated.push(path);
      log.push(`navigate ${path}`);
    },
    applyOverrides: (map) => {
      applied.push({ ...map });
      log.push("applyOverrides");
    },
    getMode: () => options.mode ?? "fixture",
    getCapabilities: () => options.capabilities ?? [],
  });
  return { runner, api, log, navigated, applied };
}

describe("availability", () => {
  it("disables the recovery scenario in fixture mode with the live-only reason", () => {
    const result = availability(scenario("write-recovery"), "fixture", ["faultInjection"]);
    expect(result).toEqual({ enabled: false, reason: "Disponível apenas ao vivo" });
  });

  it("disables the recovery scenario in live mode when the API lacks faultInjection", () => {
    const result = availability(scenario("write-recovery"), "live", ["reset"]);
    expect(result.enabled).toBe(false);
    expect(result.reason).toContain("faultInjection");
  });

  it("enables the recovery scenario in live mode when the API reports faultInjection", () => {
    expect(availability(scenario("write-recovery"), "live", ["reset", "faultInjection"])).toEqual({ enabled: true });
  });

  it("enables a both-mode scenario in either mode", () => {
    expect(availability(scenario("happy-delivery"), "fixture", []).enabled).toBe(true);
    expect(availability(scenario("happy-delivery"), "live", []).enabled).toBe(true);
  });
});

describe("runner step order", () => {
  it("runs the assistant scenario steps in table order and completes", async () => {
    const log: Log = [];
    const { runner, navigated } = setup({ log });
    await runner.select("assistant-delivery");
    const count = scenario("assistant-delivery").steps.length;
    for (let i = 0; i < count; i += 1) await runner.next();

    expect(navigated).toEqual(["/rotas", "/rota", "/rota", "/rota"]);
    expect(log.filter((entry) => entry.startsWith("navigate"))).toEqual([
      "navigate /rotas",
      "navigate /rota",
      "navigate /rota",
      "navigate /rota",
    ]);
    expect(log.indexOf("acceptRoute")).toBeLessThan(log.indexOf("startRouteAssistantBriefing"));
    expect(runner.getState()).toMatchObject({ status: "complete", stepIndex: count });
  });

  it("disables Next after the final step by ignoring further calls", async () => {
    const { runner, api } = setup();
    await runner.select("assistant-delivery");
    const count = scenario("assistant-delivery").steps.length;
    for (let i = 0; i < count + 2; i += 1) await runner.next();
    expect(runner.getState().status).toBe("complete");
    expect(api.askRouteAssistantQuestion).toHaveBeenCalledTimes(2);
  });
});

describe("runner in-flight guard", () => {
  it("ignores a second next while the first step is running", async () => {
    let resolveAccept: () => void = () => {};
    const acceptGate = new Promise<void>((resolve) => {
      resolveAccept = resolve;
    });
    const log: Log = [];
    const api = fakeApi(log, { acceptRoute: () => acceptGate.then(() => undefined) });
    const { runner } = setup({ api, log });
    await runner.select("assistant-delivery");

    const first = runner.next();
    const second = runner.next();
    expect(runner.getState().status).toBe("running");
    resolveAccept();
    await Promise.all([first, second]);

    expect(api.acceptRoute).toHaveBeenCalledTimes(1);
    expect(runner.getState().stepIndex).toBe(1);
  });
});

describe("runner failure and retry", () => {
  it("marks the step failed with the error, then retries the same step on next", async () => {
    const log: Log = [];
    let attempts = 0;
    const api = fakeApi(log, {
      acceptRoute: async () => {
        attempts += 1;
        if (attempts === 1) throw new Error("boom");
        return undefined;
      },
    });
    const { runner, api: port } = setup({ api, log });
    await runner.select("assistant-delivery");

    await runner.next();
    expect(runner.getState()).toMatchObject({ status: "failed", stepIndex: 0, error: "boom" });

    await runner.next();
    expect(port.acceptRoute).toHaveBeenCalledTimes(2);
    expect(runner.getState()).toMatchObject({ status: "ready", stepIndex: 1 });
    expect(runner.getState().error).toBeUndefined();
  });
});

describe("runner presets", () => {
  it("applies the preset overrides on select without calling the API in fixture mode", async () => {
    const { runner, api, applied } = setup({ mode: "fixture" });
    await runner.select("route-conflict");
    expect(applied.at(-1)).toEqual({ acceptRoute: "routeInProgress" });
    expect(Object.values(api).every((fn) => (fn as ReturnType<typeof vi.fn>).mock.calls.length === 0)).toBe(true);
    expect(runner.getState()).toMatchObject({ scenarioId: "route-conflict", stepIndex: 0, status: "ready" });
  });

  it("selecting another scenario applies its overrides and sends no reset", async () => {
    const log: Log = [];
    const { runner, applied } = setup({ mode: "live", log });
    await runner.select("happy-delivery");
    log.length = 0;
    await runner.select("offline-courier");

    expect(applied.at(-1)).toEqual({ setAvailability: "offline" });
    expect(log.filter((entry) => entry.toLowerCase().includes("reset"))).toEqual([]);
    expect(log).toEqual(["applyOverrides"]);
  });

  it("runs the live preset in live mode and tolerates a conflict already in place", async () => {
    const api = fakeApi([], {
      acceptRoute: async () => {
        throw Object.assign(new Error("taken"), { status: 409 });
      },
    });
    const { runner } = setup({ mode: "live", api });
    await runner.select("route-conflict");
    expect(api.acceptRoute).toHaveBeenCalledTimes(1);
    expect(runner.getState()).toMatchObject({ status: "ready", stepIndex: 0 });
  });

  it("marks the scenario failed when the live preset fails with a non-conflict error", async () => {
    const api = fakeApi([], {
      acceptRoute: async () => {
        throw new Error("network down");
      },
    });
    const { runner } = setup({ mode: "live", api });
    await runner.select("route-conflict");
    expect(runner.getState()).toMatchObject({ status: "failed", error: "network down" });
  });
});

describe("runner clear and restart", () => {
  it("clear returns to idle, restores default examples, and sends no reset", async () => {
    const log: Log = [];
    const { runner, applied } = setup({ log });
    await runner.select("happy-delivery");
    log.length = 0;
    runner.clear();

    expect(runner.getState()).toEqual({ scenarioId: null, stepIndex: 0, status: "idle" });
    expect(applied.at(-1)).toEqual({});
    expect(log).toEqual(["applyOverrides"]);
  });

  it("restart returns the selected scenario to step zero", async () => {
    const { runner } = setup();
    await runner.select("assistant-delivery");
    await runner.next();
    await runner.restart();
    expect(runner.getState()).toMatchObject({ scenarioId: "assistant-delivery", stepIndex: 0, status: "ready" });
  });

  it("notifies subscribers of state changes and stops after unsubscribe", async () => {
    const { runner } = setup();
    const listener = vi.fn();
    const unsubscribe = runner.subscribe(listener);
    await runner.select("happy-delivery");
    expect(listener).toHaveBeenCalled();
    const calls = listener.mock.calls.length;
    unsubscribe();
    runner.clear();
    expect(listener.mock.calls.length).toBe(calls);
  });
});
