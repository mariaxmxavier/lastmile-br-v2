// Scripted playback of demo scenarios 1 to 8 in fixture mode. It drives the real runner
// through the real `api` object and the real request bus, with fetch stubbed to fail, so a
// regression shows up as a failed step, a missing error status, or a network call.
// Live mode is checked by the curl smoke run recorded in tasks/05-integration/task.md.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  api,
  clearClientMode,
  clearExampleOverrides,
  setClientMode,
  setExampleOverrides,
} from "../../api/client";
import { operationFixtures } from "../../api/fixtures.generated";
import { subscribe, type RequestEvent } from "../../api/requestEvents";
import { createRunner, type ScenarioRunner } from "./domain/runner";
import { SCENARIOS } from "./domain/scenarios";
import type { Scenario } from "./domain/types";

/** Scenarios 1 to 8 of the design table. Write recovery is live only and is excluded here. */
const FIXTURE_IDS = [
  "happy-delivery",
  "assistant-delivery",
  "route-conflict",
  "new-courier",
  "mission-reward",
  "assistant-guardrails",
  "earnings-error",
  "offline-courier",
] as const;

function scenarioOf(id: string): Scenario {
  const scenario = SCENARIOS.find((item) => item.id === id);
  if (!scenario) throw new Error(`missing scenario ${id}`);
  return scenario;
}

let finished: RequestEvent[] = [];
let unsubscribe: () => void;
let fetchSpy: ReturnType<typeof vi.fn>;

beforeEach(() => {
  finished = [];
  setClientMode("fixture");
  clearExampleOverrides();
  fetchSpy = vi.fn(() => {
    throw new Error("fixture mode must not call fetch");
  });
  vi.stubGlobal("fetch", fetchSpy);
  unsubscribe = subscribe((event) => {
    if (event.phase === "finished") finished.push(event);
  });
});

afterEach(() => {
  unsubscribe();
  clearExampleOverrides();
  clearClientMode();
  vi.unstubAllGlobals();
});

function makeRunner(): ScenarioRunner {
  return createRunner({
    api,
    navigate: () => {},
    applyOverrides: (overrides) => setExampleOverrides(overrides),
    getMode: () => "fixture",
    getCapabilities: () => [],
  });
}

/** Selects the scenario and presses Next until it is complete or stops making progress. */
async function playToEnd(runner: ScenarioRunner, scenario: Scenario): Promise<void> {
  await runner.select(scenario.id);
  for (let guard = 0; guard <= scenario.steps.length; guard += 1) {
    if (runner.getState().status === "complete") return;
    await runner.next();
  }
}

describe("fixture playback of scenarios 1 to 8", () => {
  for (const id of FIXTURE_IDS) {
    it(`${id} runs every step to complete with no network calls`, async () => {
      const scenario = scenarioOf(id);
      const runner = makeRunner();

      await playToEnd(runner, scenario);

      expect(runner.getState()).toMatchObject({
        scenarioId: id,
        status: "complete",
        stepIndex: scenario.steps.length,
      });
      expect(finished.length).toBeGreaterThan(0);
      expect(finished.every((event) => event.mode === "fixture")).toBe(true);
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it(`${id} tags each guided step call as a step in the request observer`, async () => {
      const scenario = scenarioOf(id);
      const runner = makeRunner();
      await runner.select(scenario.id);

      for (let index = 0; index < scenario.steps.length; index += 1) {
        const before = finished.length;
        await runner.next();
        const stepEvents = finished.slice(before);
        expect(stepEvents.length, `step ${index + 1} made no request`).toBeGreaterThan(0);
        expect(
          stepEvents.every((event) => event.source === "step"),
          `step ${index + 1} requests must be tagged as step`,
        ).toBe(true);
      }
    });
  }
});

describe("expected error statuses in fixture playback", () => {
  it("route conflict returns the 409 routeInProgress contract body", async () => {
    const runner = makeRunner();
    await playToEnd(runner, scenarioOf("route-conflict"));

    const conflict = finished.find((event) => event.operationId === "acceptRoute" && event.status === 409);
    expect(conflict?.outcome).toBe("client_error");
    expect(conflict?.responseBody).toEqual(operationFixtures.acceptRoute.errorExamples.routeInProgress.body);
  });

  it("mission reward second claim returns the 409 NOT_CLAIMABLE body", async () => {
    const runner = makeRunner();
    await playToEnd(runner, scenarioOf("mission-reward"));

    const notClaimable = finished.find((event) => event.operationId === "claimMission" && event.status === 409);
    expect(notClaimable?.responseBody).toEqual(operationFixtures.claimMission.errorExamples.notClaimable.body);
  });

  it("guardrails return 422 invalidMessage and then 401 missingToken", async () => {
    const runner = makeRunner();
    await playToEnd(runner, scenarioOf("assistant-guardrails"));

    const statuses = finished
      .filter((event) => event.operationId === "sendAssistantMessage")
      .map((event) => event.status);
    expect(statuses).toEqual([422, 401]);
  });

  it("earnings error returns 400 invalidPeriod", async () => {
    const runner = makeRunner();
    await playToEnd(runner, scenarioOf("earnings-error"));

    const invalid = finished.find((event) => event.operationId === "getEarnings");
    expect(invalid?.status).toBe(400);
    expect(invalid?.responseBody).toEqual(operationFixtures.getEarnings.errorExamples.invalidPeriod.body);
  });
});

describe("token handling in the observer", () => {
  it("omits the Authorization header only on the guardrail 401 step", async () => {
    const runner = makeRunner();
    await playToEnd(runner, scenarioOf("assistant-guardrails"));

    const [valid, unauthenticated] = finished.filter((event) => event.operationId === "sendAssistantMessage");
    expect(valid?.requestHeaders.Authorization).toBe("Bearer [redacted]");
    expect(unauthenticated?.requestHeaders).not.toHaveProperty("Authorization");
  });
});
