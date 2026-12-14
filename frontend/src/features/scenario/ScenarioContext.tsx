"use client";

// Scenario state for the demo. One provider wraps the app; any screen reads it with `useScenario()`.
// Reads GET /api/scenario on mount. Switching and reset go through POST /api/scenario and
// POST /api/demo/reset. Stale responses are ignored when two actions overlap.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ApiV2Error,
  apiBase,
  getScenario,
  resetDemo,
  setScenario,
  type DemoResetResponse,
  type ScenarioFeatures,
  type ScenarioId,
  type ScenarioState,
} from "../../api/v2";
import { NO_FEATURES, isFeatureEnabled, type FeatureKey } from "./model";

export type ScenarioStatus = "idle" | "loading" | "ready" | "error";

export interface ScenarioContextValue {
  status: ScenarioStatus;
  /** Last scenario the API reported. Null until the first successful read. */
  scenario: ScenarioState | null;
  /** Feature flags of the active scenario. All false until the API answers. */
  features: Readonly<ScenarioFeatures>;
  /** pt-BR message for the last failed action, or null. */
  error: string | null;
  /** Counts from the last demo reset, or null. */
  lastReset: DemoResetResponse | null;
  /** True while a switch, reset, or reload is in flight. */
  busy: boolean;
  select(scenarioId: ScenarioId): Promise<void>;
  reset(): Promise<void>;
  reload(): Promise<void>;
  isEnabled(key: FeatureKey): boolean;
}

const IDLE_VALUE: ScenarioContextValue = {
  status: "idle",
  scenario: null,
  features: NO_FEATURES,
  error: null,
  lastReset: null,
  busy: false,
  select: async () => {},
  reset: async () => {},
  reload: async () => {},
  isEnabled: () => false,
};

const ScenarioContext = createContext<ScenarioContextValue>(IDLE_VALUE);

function messageOf(error: unknown): string {
  if (error instanceof ApiV2Error) return error.message;
  return `Não foi possível conectar à API da demonstração em ${apiBase()}.`;
}

interface ScenarioSnapshot {
  status: ScenarioStatus;
  scenario: ScenarioState | null;
  error: string | null;
  lastReset: DemoResetResponse | null;
}

/** What a successful action changes. `lastReset` is set only by a reset. */
interface ScenarioUpdate {
  scenario: ScenarioState;
  lastReset?: DemoResetResponse;
}

export function ScenarioProvider({ children }: { children: ReactNode }) {
  const [snapshot, setSnapshot] = useState<ScenarioSnapshot>({
    status: "loading",
    scenario: null,
    error: null,
    lastReset: null,
  });
  const [busy, setBusy] = useState(false);
  const latest = useRef(0);

  /** Runs one action. The latest action wins: an older response that arrives late is dropped. */
  const run = useCallback(async (action: () => Promise<ScenarioUpdate>) => {
    const token = ++latest.current;
    setBusy(true);
    setSnapshot((previous) => ({ ...previous, status: "loading", error: null }));
    try {
      const update = await action();
      if (token !== latest.current) return;
      setSnapshot((previous) => ({
        ...previous,
        status: "ready",
        scenario: update.scenario,
        error: null,
        lastReset: update.lastReset !== undefined ? update.lastReset : previous.lastReset,
      }));
    } catch (error) {
      if (token !== latest.current) return;
      setSnapshot((previous) => ({ ...previous, status: "error", error: messageOf(error) }));
    } finally {
      if (token === latest.current) setBusy(false);
    }
  }, []);

  const reload = useCallback(() => run(async () => ({ scenario: await getScenario() })), [run]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const select = useCallback(
    (scenarioId: ScenarioId) => run(async () => ({ scenario: await setScenario(scenarioId) })),
    [run],
  );

  const reset = useCallback(
    () =>
      run(async () => {
        // The reset response has no feature flags; the follow-up read supplies them.
        const counts = await resetDemo();
        return { scenario: await getScenario(), lastReset: counts };
      }),
    [run],
  );

  const features = snapshot.scenario ? snapshot.scenario.features : NO_FEATURES;

  const value = useMemo<ScenarioContextValue>(
    () => ({
      status: snapshot.status,
      scenario: snapshot.scenario,
      features,
      error: snapshot.error,
      lastReset: snapshot.lastReset,
      busy,
      select,
      reset,
      reload,
      isEnabled: (key) => isFeatureEnabled(features, key),
    }),
    [snapshot, features, busy, select, reset, reload],
  );

  return <ScenarioContext.Provider value={value}>{children}</ScenarioContext.Provider>;
}

/**
 * Active scenario and its feature flags. Outside a provider it returns an idle value with every
 * feature disabled, so screens fail closed.
 */
export function useScenario(): ScenarioContextValue {
  return useContext(ScenarioContext);
}
