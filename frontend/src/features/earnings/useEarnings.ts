"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ApiV2Error,
  getEarningsComparison,
  getRewardTiers,
  getScenario,
  getSimulatedRewards,
} from "../../api/v2/client";
import type {
  EarningsComparison,
  IncompleteComparisonDetail,
  RewardTiersResponse,
  ScenarioState,
  SimulatedRewardDetail,
} from "../../api/v2/types";
import { COURIER_ID, TIME_SLOT } from "./model";

/** One LastMile section. "off" means the active scenario disables it, so it is not requested. */
export type Section<T> =
  | { status: "loading" }
  | { status: "ready"; data: T }
  | { status: "incomplete"; detail: IncompleteComparisonDetail }
  | { status: "error" }
  | { status: "off" };

export type ScenarioSlot = { status: "loading" } | { status: "ready"; data: ScenarioState } | { status: "error" };

export interface EarningsView {
  scenario: ScenarioSlot;
  comparison: Section<EarningsComparison>;
  rewards: Section<SimulatedRewardDetail>;
  tiers: Section<RewardTiersResponse>;
  retry: () => void;
}

const LOADING_SECTIONS: Sections = { comparison: { status: "loading" }, rewards: { status: "loading" }, tiers: { status: "loading" } };

interface Sections {
  comparison: Section<EarningsComparison>;
  rewards: Section<SimulatedRewardDetail>;
  tiers: Section<RewardTiersResponse>;
}

/** Runs one request. A 422 comparison keeps its missing inputs so the screen can explain them. */
export async function loadSection<T>(enabled: boolean, load: () => Promise<T>): Promise<Section<T>> {
  if (!enabled) return { status: "off" };
  try {
    return { status: "ready", data: await load() };
  } catch (error) {
    if (error instanceof ApiV2Error && error.incompleteComparison) {
      return { status: "incomplete", detail: error.incompleteComparison };
    }
    return { status: "error" };
  }
}

/** Loads the active scenario, then only the sections its feature flags enable. */
export function useEarnings(): EarningsView {
  const [scenario, setScenario] = useState<ScenarioSlot>({ status: "loading" });
  const [sections, setSections] = useState<Sections>(LOADING_SECTIONS);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setScenario({ status: "loading" });
    setSections(LOADING_SECTIONS);

    getScenario()
      .then(async (state) => {
        if (cancelled) return;
        setScenario({ status: "ready", data: state });
        const [comparison, rewards, tiers] = await Promise.all([
          loadSection(state.features.cross_platform_earnings_comparison, () =>
            getEarningsComparison(COURIER_ID, TIME_SLOT),
          ),
          loadSection(state.features.rewards, () => getSimulatedRewards(COURIER_ID)),
          loadSection(state.features.reward_tiers, () => getRewardTiers()),
        ]);
        if (!cancelled) setSections({ comparison, rewards, tiers });
      })
      .catch(() => {
        if (!cancelled) setScenario({ status: "error" });
      });

    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { scenario, ...sections, retry };
}
