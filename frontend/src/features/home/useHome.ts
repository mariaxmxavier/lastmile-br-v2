"use client";

import { useCallback, useEffect, useState } from "react";
import { api, type Result } from "../../api/client";
import { currentMonth } from "./format";

export const HIDE_BALANCE_KEY = "lm.hideBalance";
const AVAILABLE_KEY = "lm.available";
const RANKING_CITY = "São Paulo";

function readStorage(storage: () => Storage, key: string): string | null {
  try {
    return storage().getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(storage: () => Storage, key: string, value: string): void {
  try {
    storage().setItem(key, value);
  } catch {
    // Private mode or storage disabled: the toggle still works for this visit.
  }
}

/** Hidden-balance preference, persisted in localStorage['lm.hideBalance']. */
export function useHiddenBalance() {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    setHidden(readStorage(() => window.localStorage, HIDE_BALANCE_KEY) === "true");
  }, []);

  const toggle = useCallback(() => {
    setHidden((previous) => {
      const next = !previous;
      writeStorage(() => window.localStorage, HIDE_BALANCE_KEY, String(next));
      return next;
    });
  }, []);

  return { hidden, toggle };
}

/** Disponível/Indisponível, sent through the delivery contract. Kept for the browser session. */
export function useAvailability() {
  const [available, setAvailable] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setAvailable(readStorage(() => window.sessionStorage, AVAILABLE_KEY) === "true");
  }, []);

  const toggle = useCallback(async () => {
    if (pending) return;
    const next = !available;
    setPending(true);
    setError(null);
    try {
      await api.setAvailability({ available: next });
      setAvailable(next);
      writeStorage(() => window.sessionStorage, AVAILABLE_KEY, String(next));
    } catch {
      setError(
        next
          ? "Não deu para ficar disponível. Confira sua internet e tente de novo."
          : "Não deu para ficar indisponível. Confira sua internet e tente de novo.",
      );
    } finally {
      setPending(false);
    }
  }, [available, pending]);

  return { available, pending, error, toggle };
}

export type Earnings = Result<"getEarnings">;
export type Promotions = Result<"listPromotions">["promotions"];
export type Mission = Result<"listMissions">["missions"][number];
export type Ranking = Result<"getRanking">;

export type Section<T> =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; data: T };

function useSection<T>(load: () => Promise<T>) {
  const [state, setState] = useState<Section<T>>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setState({ status: "loading" });
    load().then(
      (data) => active && setState({ status: "ready", data }),
      () => active && setState({ status: "error" }),
    );
    return () => {
      active = false;
    };
    // `load` is a stable module-level function; `attempt` re-runs it on retry.
  }, [attempt, load]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return [state, retry] as const;
}

const loadEarnings = () => api.getEarnings({ period: "WEEK" });
const loadPromotions = () => api.listPromotions().then((r) => r.promotions);
const loadMissions = () => api.listMissions().then((r) => topMissions(r.missions));
const loadRanking = () => api.getRanking({ city: RANKING_CITY, month: currentMonth() });

/** Top 3 unclaimed missions, highest progress first. */
export function topMissions(missions: Mission[], limit = 3): Mission[] {
  const ratio = (m: Mission) => (m.progress.target > 0 ? m.progress.current / m.progress.target : 0);
  return missions
    .filter((m) => m.status !== "CLAIMED")
    .sort((a, b) => ratio(b) - ratio(a))
    .slice(0, limit);
}

export function useHomeData() {
  const [earnings, retryEarnings] = useSection(loadEarnings);
  const [promotions, retryPromotions] = useSection(loadPromotions);
  const [missions, retryMissions] = useSection(loadMissions);
  const [ranking, retryRanking] = useSection(loadRanking);
  return {
    earnings,
    promotions,
    missions,
    ranking,
    retry: { earnings: retryEarnings, promotions: retryPromotions, missions: retryMissions, ranking: retryRanking },
  };
}
