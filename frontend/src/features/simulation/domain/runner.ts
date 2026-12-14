// Pure scenario state machine. It depends only on its injected ports, never on React or fetch.
//
//   idle --select--> ready --next--> running --ok--> ready ... --last ok--> complete
//                      ^                 |
//                      +---next (retry)--+--error--> failed
//
// Each select, clear, or restart bumps a generation counter, so a step still in flight
// from an earlier selection cannot overwrite the newer state.
import { SCENARIOS } from "./scenarios";
import type {
  Availability,
  ApiPort,
  ConsoleMode,
  OverrideMap,
  RunContext,
  RunnerState,
  Scenario,
} from "./types";

export interface RunnerDeps {
  api: ApiPort;
  /** Shows a screen in the phone frame, such as `/rotas`. */
  navigate: (path: string) => void;
  /** Replaces the active fixture example overrides. */
  applyOverrides: (overrides: OverrideMap) => void;
  getMode: () => ConsoleMode;
  getCapabilities: () => readonly string[];
  /** Defaults to the built-in catalog. */
  scenarios?: readonly Scenario[];
}

export interface ScenarioRunner {
  getState(): RunnerState;
  subscribe(listener: (state: RunnerState) => void): () => void;
  /** Applies the preset. Never resets backend data. Ignored when the scenario is unavailable. */
  select(scenarioId: string): Promise<void>;
  /** Runs the next step. Ignored while a step runs, when idle, or when complete. */
  next(): Promise<void>;
  /** Returns to idle and restores the default examples. Never resets backend data. */
  clear(): void;
  /** Returns the selected scenario to step zero and applies its preset again. */
  restart(): Promise<void>;
}

/** Whether a scenario can be picked in the given mode, and the reason when it cannot. */
export function availability(
  scenario: Scenario,
  mode: ConsoleMode,
  capabilities: readonly string[],
): Availability {
  if (!scenario.modes.includes(mode)) {
    return { enabled: false, reason: mode === "fixture" ? "Disponível apenas ao vivo" : "Disponível apenas em Exemplos" };
  }
  if (scenario.requires && !capabilities.includes(scenario.requires)) {
    return { enabled: false, reason: `A API não oferece o recurso ${scenario.requires}` };
  }
  return { enabled: true };
}

function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  return "Falha na requisição";
}

export function createRunner(deps: RunnerDeps): ScenarioRunner {
  const scenarios = deps.scenarios ?? SCENARIOS;
  let state: RunnerState = { scenarioId: null, stepIndex: 0, status: "idle" };
  let generation = 0;
  let context: RunContext = {};
  let presetFailed = false;
  const listeners = new Set<(next: RunnerState) => void>();

  function update(next: RunnerState): void {
    state = next;
    for (const listener of listeners) listener(state);
  }

  function findSelected(): Scenario | undefined {
    if (state.scenarioId === null) return undefined;
    return scenarios.find((scenario) => scenario.id === state.scenarioId);
  }

  /** Applies the preset overrides and, in live mode, runs the preset setup calls. */
  async function startScenario(scenario: Scenario): Promise<void> {
    generation += 1;
    const token = generation;
    context = {};
    presetFailed = false;
    deps.applyOverrides({ ...(scenario.preset.overrides ?? {}) });

    const live = scenario.preset.live;
    if (!live || deps.getMode() !== "live") {
      update({ scenarioId: scenario.id, stepIndex: 0, status: "ready" });
      return;
    }

    update({ scenarioId: scenario.id, stepIndex: 0, status: "running" });
    try {
      await live(deps.api, context);
    } catch (error) {
      if (token !== generation) return;
      presetFailed = true;
      update({ scenarioId: scenario.id, stepIndex: 0, status: "failed", error: messageOf(error) });
      return;
    }
    if (token !== generation) return;
    update({ scenarioId: scenario.id, stepIndex: 0, status: "ready" });
  }

  async function select(scenarioId: string): Promise<void> {
    const scenario = scenarios.find((item) => item.id === scenarioId);
    if (!scenario) throw new Error(`Cenário desconhecido: ${scenarioId}`);
    if (!availability(scenario, deps.getMode(), deps.getCapabilities()).enabled) return;
    await startScenario(scenario);
  }

  async function next(): Promise<void> {
    const scenario = findSelected();
    if (!scenario) return;
    if (state.status !== "ready" && state.status !== "failed") return;

    // A failed preset is retried before any step runs.
    if (presetFailed) {
      await startScenario(scenario);
      return;
    }

    const index = state.stepIndex;
    const step = scenario.steps[index];
    if (!step) return;

    const token = generation;
    update({ scenarioId: scenario.id, stepIndex: index, status: "running" });
    try {
      deps.applyOverrides({ ...(scenario.preset.overrides ?? {}), ...(step.overrides ?? {}) });
      deps.navigate(step.screen);
      await step.run(deps.api, context);
    } catch (error) {
      if (token !== generation) return;
      update({ scenarioId: scenario.id, stepIndex: index, status: "failed", error: messageOf(error) });
      return;
    }
    if (token !== generation) return;

    const nextIndex = index + 1;
    update({
      scenarioId: scenario.id,
      stepIndex: nextIndex,
      status: nextIndex < scenario.steps.length ? "ready" : "complete",
    });
  }

  function clear(): void {
    generation += 1;
    context = {};
    presetFailed = false;
    update({ scenarioId: null, stepIndex: 0, status: "idle" });
    deps.applyOverrides({});
  }

  async function restart(): Promise<void> {
    if (state.scenarioId === null) return;
    await select(state.scenarioId);
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    select,
    next,
    clear,
    restart,
  };
}
