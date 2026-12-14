// Pure scenario rules for the demo console. No React, no fetch.
// Feature keys mirror `features` in GET /api/scenario (docs/api/contract.md section 1).
import type { ScenarioFeatures, ScenarioId } from "../../api/v2";

export type FeatureKey = keyof ScenarioFeatures;

export const SCENARIO_OPTIONS: readonly { id: ScenarioId; label: string; description: string }[] = [
  { id: "S01", label: "S01", description: "iFood convencional" },
  { id: "S05", label: "S05", description: "iFood com LastMile" },
];

/** pt-BR names of the five LastMile capabilities, in the order the MVP presents them. */
export const FEATURE_LABELS: Readonly<Record<FeatureKey, string>> = {
  rewards: "Recompensas simuladas",
  reward_tiers: "Faixas de recompensa",
  cross_platform_earnings_comparison: "Comparação de ganhos entre apps",
  collaborative_reports: "Relatos de destino",
  assisted_extraction: "Extração assistida de relatos",
};

export const FEATURE_KEYS: readonly FeatureKey[] = Object.keys(FEATURE_LABELS) as FeatureKey[];

/** Used until the API answers. Unknown is treated as disabled, so no LastMile capability shows by mistake. */
export const NO_FEATURES: Readonly<ScenarioFeatures> = Object.freeze({
  rewards: false,
  reward_tiers: false,
  cross_platform_earnings_comparison: false,
  collaborative_reports: false,
  assisted_extraction: false,
});

export function isFeatureEnabled(features: Readonly<ScenarioFeatures>, key: FeatureKey): boolean {
  return features[key] === true;
}

/** Keys of the features that the active scenario enables, in presentation order. */
export function enabledFeatureKeys(features: Readonly<ScenarioFeatures>): FeatureKey[] {
  return FEATURE_KEYS.filter((key) => isFeatureEnabled(features, key));
}

export function scenarioDescription(id: ScenarioId | null): string {
  return SCENARIO_OPTIONS.find((option) => option.id === id)?.description ?? "";
}
