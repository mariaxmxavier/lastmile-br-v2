"use client";

// Shift data for Início. Each LastMile call runs only when the active scenario enables its
// feature, so S01 makes no capability request at all. Feature flags come from the scenario context.
import { useEffect, useState } from "react";
import {
  ApiV2Error,
  getEarningsComparison,
  getSimulatedRewards,
  type EarningsComparison,
  type SimulatedRewardDetail,
} from "../../api/v2";
import { useScenario } from "../scenario";

/** The courier of the seeded demo shift (dataset COU001). */
export const DEMO_COURIER_ID = "COU001";

export type Resource<T> =
  | { status: "off" }
  | { status: "loading" }
  | { status: "ready"; data: T }
  | { status: "incomplete"; message: string; missing: string[] }
  | { status: "error"; message: string };

const OFF: Resource<never> = { status: "off" };
const LOADING: Resource<never> = { status: "loading" };

function errorResource(error: unknown): Resource<never> {
  if (error instanceof ApiV2Error) {
    const incomplete = error.incompleteComparison;
    if (incomplete) {
      return {
        status: "incomplete",
        message: incomplete.message,
        missing: incomplete.missing.map((item) => item.reason),
      };
    }
    return { status: "error", message: error.message };
  }
  return { status: "error", message: "Não foi possível carregar o turno." };
}

/**
 * Loads one resource while `enabled`. `key` identifies the request (scenario and courier), so a
 * stale result from an earlier key is never shown.
 */
function useResource<T>(enabled: boolean, key: string, load: () => Promise<T>): Resource<T> {
  const [settled, setSettled] = useState<{ key: string; resource: Resource<T> } | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    load().then(
      (data) => {
        if (active) setSettled({ key, resource: { status: "ready", data } });
      },
      (error: unknown) => {
        if (active) setSettled({ key, resource: errorResource(error) });
      },
    );
    return () => {
      active = false;
    };
    // `load` is a new closure on each render. `key` and `enabled` describe the request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, key]);

  if (!enabled) return OFF;
  if (settled === null || settled.key !== key) return LOADING;
  return settled.resource;
}

export interface ShiftState {
  /** True once the scenario has been read from the API. */
  scenarioKnown: boolean;
  comparison: Resource<EarningsComparison>;
  rewards: Resource<SimulatedRewardDetail>;
}

export function useShift(courierId: string = DEMO_COURIER_ID): ShiftState {
  const { scenario, isEnabled } = useScenario();
  const scenarioId = scenario?.scenario_id ?? "none";
  const scenarioKnown = scenario !== null;

  const comparison = useResource(
    scenarioKnown && isEnabled("cross_platform_earnings_comparison"),
    `${scenarioId}:${courierId}:comparison`,
    () => getEarningsComparison(courierId, "day"),
  );
  const rewards = useResource(
    scenarioKnown && isEnabled("rewards"),
    `${scenarioId}:${courierId}:rewards`,
    () => getSimulatedRewards(courierId),
  );

  return { scenarioKnown, comparison, rewards };
}
