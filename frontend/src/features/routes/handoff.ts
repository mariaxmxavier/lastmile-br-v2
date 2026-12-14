// Keeps the route this tab accepted and advanced, so Rota em andamento opens on
// the right step even in fixture mode, where getCurrentRoute returns one canned
// example. Session-scoped; cleared when the courier goes back to Início.
import type { CurrentRoute } from "./model";

const KEY = "lastmile.currentRoute";

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

export function saveCurrentRoute(route: CurrentRoute): void {
  storage()?.setItem(KEY, JSON.stringify(route));
}

export function readCurrentRoute(): CurrentRoute | null {
  const raw = storage()?.getItem(KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as CurrentRoute;
    return parsed && typeof parsed.id === "string" && Array.isArray(parsed.stops) ? parsed : null;
  } catch {
    return null;
  }
}

export function clearCurrentRoute(): void {
  storage()?.removeItem(KEY);
}
