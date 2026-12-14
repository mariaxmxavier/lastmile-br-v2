// View model for Ganhos (V2). Pure functions only: no React, no fetch.
// Money arrives as strings ("91.84") from api/v2 and is shown through formatBRL. Unknown money stays "Indisponível".
import { formatBRL } from "../../ui/formatMoney";
import type {
  ClaimStatus,
  EarningsComparison,
  EarningsPlatform,
  Money,
  Provenance,
  RewardTier,
  RewardTiersResponse,
  ScenarioState,
  SimulatedRewardDetail,
} from "../../api/v2/types";

/** Demo courier of the research dataset (courier-activity/couriers.csv). */
export const COURIER_ID = "COU001";
/** The dataset only has the "day" time slot. */
export const TIME_SLOT = "day";

export const TIER_LABEL: Record<RewardTier, string> = {
  silver: "Prata",
  gold: "Ouro",
  platinum: "Platina",
};

export const PROVENANCE_LABEL: Record<Provenance, string> = {
  synthetic: "Sintético",
  reported: "Declarado",
  verified: "Verificado",
  derived: "Calculado",
  real_aggregate: "Agregado real",
};

/** "Declarado" is a platform observation; "Registrado" is a delivery row. Neither is verified income. */
export const CLAIM_LABEL: Record<ClaimStatus, string> = {
  synthetic_reported: "Declarado",
  synthetic_recorded: "Registrado",
};

export const UNMEASURED_LABEL: Record<string, string> = {
  contribution_margin: "Margem de contribuição",
  incremental_orders: "Pedidos incrementais",
  retention_d30: "Retenção D30",
};

export const THRESHOLD_COPY = "Sem limite de desempenho definido no dataset.";

// ---- Money -----------------------------------------------------------------

/** Formats a contract money value. Null (unknown) is shown as "Indisponível", never as zero. */
export function formatMoney(money: Money | null | undefined): string {
  if (!money) return "Indisponível";
  return formatBRL(Math.round(Number(money.amount) * 100) / 100);
}

// ---- Dates and counts ------------------------------------------------------

/** Dataset timestamps are local wall time: "2026-11-01T10:15:00". Slicing keeps them unshifted. */
const DATE_TIME = /^\d{4}-(\d{2})-(\d{2})T(\d{2}:\d{2})/;
const CLOCK = /T(\d{2}:\d{2})/;

/** "01/11 10:15", or null when the timestamp is missing. */
export function formatDateTime(iso: string | null): string | null {
  const match = iso ? DATE_TIME.exec(iso) : null;
  return match ? `${match[2]}/${match[1]} ${match[3]}` : null;
}

function formatClock(iso: string | null): string | null {
  const match = iso ? CLOCK.exec(iso) : null;
  return match ? match[1] : null;
}

function count(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

// ---- Comparison ------------------------------------------------------------

export interface PlatformView {
  id: string;
  label: string;
  claim: string;
  provenance: string;
  source: string;
  coverage: string;
  total: string;
  perHour: string;
}

export function sourceLabel(source: EarningsPlatform["source"]): string {
  const file = source.dataset.split("/").pop() ?? source.dataset;
  return `Fonte: ${file} · ${source.record_ids.join(", ")}`;
}

export function coverageLabel(platform: EarningsPlatform): string {
  const { coverage } = platform;
  const volume =
    coverage.delivery_count !== null
      ? count(coverage.delivery_count, "entrega", "entregas")
      : count(coverage.observation_count, "observação", "observações");
  const start = formatDateTime(coverage.period_start);
  const end = formatClock(coverage.period_end);
  const period = start && end ? `${start} a ${end}` : "sem horário no dataset";
  return `${volume} · ${coverage.working_time_min} min trabalhados · ${period}`;
}

export function platformViews(comparison: EarningsComparison): PlatformView[] {
  return comparison.platforms.map((platform) => ({
    id: platform.platform,
    label: platform.label,
    claim: CLAIM_LABEL[platform.claim_status],
    provenance: PROVENANCE_LABEL[platform.provenance],
    source: sourceLabel(platform.source),
    coverage: coverageLabel(platform),
    total: formatMoney(platform.delivery_payment_total),
    perHour: formatMoney(platform.per_hour),
  }));
}

/** "0 de 2 valores verificados". Derived from provenance, so a verified value would show up. */
export function verificationSummary(comparison: EarningsComparison): string {
  // Widened on purpose: the contract types this as "synthetic" today, but a verified value must still count.
  const verified = comparison.platforms.filter((platform) => (platform.provenance as Provenance) === "verified").length;
  return `${verified} de ${comparison.platforms.length} valores verificados`;
}

export function unmeasuredLabels(keys: ReadonlyArray<string>): string[] {
  return keys.map((key) => UNMEASURED_LABEL[key] ?? key);
}

// ---- Simulated rewards -----------------------------------------------------

export interface RewardTotalsView {
  conventional: string;
  conventionalCount: number;
  simulated: string;
  eligibleCount: number;
}

/** Conventional payment and simulated reward stay as two figures. They are never summed. */
export function rewardTotals(detail: SimulatedRewardDetail): RewardTotalsView {
  return {
    conventional: formatMoney(detail.conventional_delivery_payment.total),
    conventionalCount: detail.conventional_delivery_payment.delivery_count,
    simulated: formatMoney(detail.simulated_reward.total),
    eligibleCount: detail.simulated_reward.eligible_delivery_count,
  };
}

export interface DeliveryRewardView {
  deliveryId: string;
  destination: string;
  completed: string;
  conventional: string;
  reward: string;
  tier: RewardTier | null;
  tierLabel: string | null;
  ruleVersion: string;
  eligible: boolean;
}

export function deliveryRewardRows(detail: SimulatedRewardDetail): DeliveryRewardView[] {
  return detail.deliveries.map((delivery) => {
    const reward = delivery.simulated_reward;
    const tier = reward.tier;
    return {
      deliveryId: delivery.delivery_id,
      destination: delivery.destination_id,
      completed: formatDateTime(delivery.completed_at) ?? "Horário indisponível",
      conventional: formatMoney(delivery.conventional_payment),
      reward: reward.eligible && reward.amount ? formatMoney(reward.amount) : "Sem recompensa",
      tier,
      tierLabel: tier ? TIER_LABEL[tier] : null,
      ruleVersion: reward.rule_version,
      eligible: reward.eligible,
    };
  });
}

export interface TierView {
  tier: RewardTier;
  label: string;
  amount: string;
  assignment: string;
  threshold: string;
  sourceQuote: string | null;
  sourcePath: string | null;
  current: boolean;
}

export function tierViews(response: RewardTiersResponse, current: RewardTier | null): TierView[] {
  return response.tiers.map((tier) => ({
    tier: tier.tier,
    label: TIER_LABEL[tier.tier],
    amount: `${formatMoney(tier.amount_per_delivery)} por entrega`,
    assignment: tier.criteria.assignment,
    threshold: THRESHOLD_COPY,
    sourceQuote: tier.criteria.source_quote ?? null,
    sourcePath: tier.criteria.source_path ?? null,
    current: tier.tier === current,
  }));
}

export function scenarioLabel(scenario: ScenarioState): string {
  return `Cenário ${scenario.scenario_id}`;
}

/** True when the active scenario enables any LastMile capability. S01 enables none. */
export function hasLastMileFeatures(scenario: ScenarioState): boolean {
  const features = scenario.features;
  return (
    features.rewards ||
    features.reward_tiers ||
    features.cross_platform_earnings_comparison ||
    features.collaborative_reports ||
    features.assisted_extraction
  );
}
