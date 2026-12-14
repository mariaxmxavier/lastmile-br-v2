// App layer of the simulation console. It binds the pure scenario runner to the API client,
// the runtime mode, the demo-only reset route, the router, and the request event bus.
// Screens never import this module; only the console UI does.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  api,
  DEFAULT_LIVE_BASE_URL,
  getClientMode,
  setClientMode,
  setExampleOverrides,
} from "../../api/client";
import { subscribe, type RequestEvent } from "../../api/requestEvents";
import { clearCurrentRoute } from "../routes/handoff";
import { availability, createRunner, type ScenarioRunner } from "./domain/runner";
import { SCENARIOS } from "./domain/scenarios";
import type { ConsoleMode, RunnerState, Scenario } from "./domain/types";

/** Gate in front of the phone frame. Screens mount only when it is `ready`. */
export type GateStatus = "ready" | "resetting" | "failed";

export interface ScenarioView {
  scenario: Scenario;
  enabled: boolean;
  /** Why the scenario is disabled in the current mode or with the reported capabilities. */
  reason?: string;
  selected: boolean;
}

export interface SimulationConsole {
  mode: ConsoleMode;
  gate: GateStatus;
  /** Shown when the gate is `failed`, with the recovery to take. */
  gateError?: string;
  /** Non-blocking message, such as an unreachable API on switch to live. */
  notice?: string;
  scenarios: readonly ScenarioView[];
  runner: RunnerState;
  /** Request entries in the order they started; a finished event replaces its pending entry. */
  entries: readonly RequestEvent[];
  clearRequests(): void;
  selectMode(mode: ConsoleMode): Promise<void>;
  selectScenario(id: string): Promise<void>;
  next(): Promise<void>;
  clearScenario(): void;
  reset(): Promise<void>;
}

const MAX_ENTRIES = 200;

function liveBaseUrl(): string {
  // Next.js inlines NEXT_PUBLIC_* at build time; the literal access must stay as written.
  const raw = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();
  return raw ? raw.replace(/\/+$/, "") : DEFAULT_LIVE_BASE_URL;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : "Erro desconhecido";
}

/** Reads the capabilities reported by `GET /health`. Throws when the API does not answer 2xx. */
async function fetchCapabilities(): Promise<string[]> {
  const response = await fetch(`${liveBaseUrl()}/health`, { headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`A verificação da API retornou HTTP ${response.status}`);
  const body: unknown = await response.json();
  const reported = typeof body === "object" && body !== null ? (body as { capabilities?: unknown }).capabilities : undefined;
  return Array.isArray(reported) ? reported.filter((item): item is string => typeof item === "string") : [];
}

/** Reseeds the demo data through the demo-only route. Sends no Authorization header. */
async function postDemoReset(): Promise<void> {
  const response = await fetch(`${liveBaseUrl()}/demo/v1.0/reset`, {
    method: "POST",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error(`A restauração retornou HTTP ${response.status}`);
}

function requestSignature(event: RequestEvent): string {
  return JSON.stringify([
    event.operationId, event.method, event.path, event.mode, event.source,
    event.status, event.outcome, event.requestHeaders, event.requestBody, event.responseBody,
  ]);
}

function upsertEntry(previous: RequestEvent[], event: RequestEvent): RequestEvent[] {
  const index = previous.findIndex((entry) => entry.id === event.id);
  if (event.phase === "finished") {
    // Completions for cleared or evicted requests must not repopulate the panel.
    if (index < 0) return previous;
    const signature = requestSignature(event);
    const duplicate = previous.findIndex((entry, position) =>
      position !== index && entry.phase === "finished" && requestSignature(entry) === signature,
    );
    if (duplicate > index) return previous.filter((_, position) => position !== index);
    return previous
      .map((entry, position) => position === index ? event : entry)
      .filter((_, position) => position !== duplicate);
  }
  if (index >= 0) return previous;
  const next = [...previous, event];
  return next.length > MAX_ENTRIES ? next.slice(next.length - MAX_ENTRIES) : next;
}

export function useSimulation(): SimulationConsole {
  const router = useRouter();
  const routerRef = useRef(router);
  routerRef.current = router;

  const [mode, setMode] = useState<ConsoleMode>(() => getClientMode());
  const modeRef = useRef<ConsoleMode>(mode);
  const [gate, setGate] = useState<GateStatus>(() => (mode === "live" ? "resetting" : "ready"));
  const [gateError, setGateError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [capabilities, setCapabilities] = useState<readonly string[]>([]);
  const capabilitiesRef = useRef<readonly string[]>([]);
  const [entries, setEntries] = useState<RequestEvent[]>([]);
  const [runnerState, setRunnerState] = useState<RunnerState>({ scenarioId: null, stepIndex: 0, status: "idle" });

  const runnerRef = useRef<ScenarioRunner | null>(null);
  if (runnerRef.current === null) {
    runnerRef.current = createRunner({
      api,
      navigate: (path) => routerRef.current.push(path),
      applyOverrides: (overrides) => setExampleOverrides(overrides),
      getMode: () => modeRef.current,
      getCapabilities: () => capabilitiesRef.current,
    });
  }
  const runner = runnerRef.current;

  useEffect(() => runner.subscribe(setRunnerState), [runner]);
  useEffect(() => subscribe((event) => setEntries((previous) => upsertEntry(previous, event))), []);

  const commitMode = useCallback((next: ConsoleMode) => {
    modeRef.current = next;
    setClientMode(next);
    setMode(next);
  }, []);

  const applyCapabilities = useCallback((next: readonly string[]) => {
    capabilitiesRef.current = next;
    setCapabilities(next);
  }, []);

  /** Gate closed while the backend reseeds; the screens render only after it succeeds. */
  const runReset = useCallback(async (): Promise<void> => {
    setGate("resetting");
    setGateError(undefined);
    try {
      await postDemoReset();
    } catch (error) {
      setGate("failed");
      setGateError(`Falha ao restaurar os dados: ${messageOf(error)}. Tente de novo ou mude para Exemplos.`);
      return;
    }
    clearCurrentRoute();
    setEntries([]);
    setGate("ready");
    try {
      await runner.restart();
    } catch (error) {
      setNotice(messageOf(error));
    }
  }, [runner]);

  // Mount in live mode: confirm the API, then reseed before any screen request.
  const booted = useRef(false);
  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    if (modeRef.current !== "live") return;
    void (async () => {
      try {
        applyCapabilities(await fetchCapabilities());
      } catch {
        commitMode("fixture");
        applyCapabilities([]);
        setGate("ready");
        setNotice(`Não foi possível acessar a API em ${liveBaseUrl()}. O modo Exemplos continua ativo.`);
        return;
      }
      await runReset();
    })();
  }, [applyCapabilities, commitMode, runReset]);

  const selectMode = useCallback(
    async (next: ConsoleMode): Promise<void> => {
      if (next === modeRef.current) return;
      setNotice(undefined);
      if (next === "fixture") {
        runner.clear();
        clearCurrentRoute();
        setEntries([]);
        commitMode("fixture");
        applyCapabilities([]);
        setGate("ready");
        setGateError(undefined);
        return;
      }
      try {
        const reported = await fetchCapabilities();
        runner.clear();
        setEntries([]);
        commitMode("live");
        applyCapabilities(reported);
      } catch {
        setNotice(`Não foi possível acessar a API em ${liveBaseUrl()}. O modo Exemplos continua ativo.`);
        return;
      }
      await runReset();
    },
    [applyCapabilities, commitMode, runReset, runner],
  );

  const selectScenario = useCallback(
    async (id: string): Promise<void> => {
      setNotice(undefined);
      try {
        await runner.select(id);
      } catch (error) {
        setNotice(messageOf(error));
      }
    },
    [runner],
  );

  const next = useCallback(async (): Promise<void> => {
    try {
      await runner.next();
    } catch (error) {
      setNotice(messageOf(error));
    }
  }, [runner]);

  const clearScenario = useCallback(() => runner.clear(), [runner]);

  /** Live: reseed the data, clear the panel, and restart the scenario. Fixture: clear and restart only. */
  const reset = useCallback(async (): Promise<void> => {
    setNotice(undefined);
    if (modeRef.current === "live") {
      await runReset();
      return;
    }
    setEntries([]);
    try {
      await runner.restart();
    } catch (error) {
      setNotice(messageOf(error));
    }
  }, [runReset, runner]);

  const scenarios = useMemo<ScenarioView[]>(
    () =>
      SCENARIOS.map((scenario) => {
        const verdict = availability(scenario, mode, capabilities);
        return {
          scenario,
          enabled: verdict.enabled,
          reason: verdict.reason,
          selected: runnerState.scenarioId === scenario.id,
        };
      }),
    [capabilities, mode, runnerState.scenarioId],
  );

  return {
    mode,
    gate,
    gateError,
    notice,
    scenarios,
    runner: runnerState,
    entries,
    clearRequests: () => setEntries([]),
    selectMode,
    selectScenario,
    next,
    clearScenario,
    reset,
  };
}
