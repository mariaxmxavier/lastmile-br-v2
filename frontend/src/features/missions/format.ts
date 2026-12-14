// pt-BR display helpers for Missões and Ranking. Formatting only: points, prizes and
// next-tier gaps come from the gamification contract and are never computed here.
import { formatBRL } from "../../ui/formatMoney";
import type { Mission, MissionPeriod, Ranking, RankingPrize, Reward } from "./types";

const TIME_ZONE = "America/Sao_Paulo";

const PERIOD_LABEL: Record<MissionPeriod, string> = {
  DAILY: "Diária",
  WEEKLY: "Semanal",
  MONTHLY: "Mensal",
};

export function periodLabel(period: MissionPeriod): string {
  return PERIOD_LABEL[period];
}

const dayMonth = new Intl.DateTimeFormat("pt-BR", { timeZone: TIME_ZONE, day: "2-digit", month: "2-digit" });
const hourMinute = new Intl.DateTimeFormat("pt-BR", {
  timeZone: TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** "2026-12-13T23:59:59-03:00" -> "Acaba em 13/12, às 23h59" (São Paulo time, as in the iFood app). */
export function formatExpiry(endsAt: string): string {
  const date = new Date(endsAt);
  const [hour, minute] = hourMinute.format(date).split(":");
  return `Acaba em ${dayMonth.format(date)}, às ${hour}h${minute}`;
}

/** Earned-badge date: "14/03/2026". */
export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: TIME_ZONE, dateStyle: "short" }).format(new Date(iso));
}

const integer = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const points = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });

/** "+R$ 25,00" for money, "+500 XP" for XP. */
export function formatReward(reward: Reward): string {
  return reward.kind === "MONEY" ? `+${formatBRL(reward.amount)}` : `+${integer.format(reward.amount)} XP`;
}

/** Reward value without the sign, for the reveal: "R$ 8,00" or "500 XP". */
export function formatRewardValue(reward: Reward): string {
  return reward.kind === "MONEY" ? formatBRL(reward.amount) : `${integer.format(reward.amount)} XP`;
}

export function formatPoints(value: number): string {
  return points.format(value);
}

export function progressPercent(mission: Mission): number {
  const { current, target } = mission.progress;
  if (target <= 0) return 100;
  return Math.round((Math.min(current, target) / target) * 100);
}

const PRIZE_LABEL: Record<RankingPrize, string> = {
  MOTORCYCLE: "Moto 0 km",
  CASH_1000: formatBRL(1000),
  CASH_100: formatBRL(100),
  NONE: "Sem prêmio",
};

export function prizeLabel(prize: RankingPrize): string {
  return PRIZE_LABEL[prize];
}

/** The target named in "faltam N pontos para …". */
function prizeTarget(prize: RankingPrize): string {
  return prize === "MOTORCYCLE" ? "a moto" : PRIZE_LABEL[prize];
}

/** "faltam 40 pontos para R$ 1.000,00"; a holding message when already in the top tier. */
export function nextTierText(ranking: Ranking): string {
  const next = ranking.nextTier;
  if (!next) return "Você está na faixa da moto. Segure a posição até o fim do mês.";
  const n = next.pointsNeeded;
  const verb = n === 1 ? "falta" : "faltam";
  const noun = n === 1 ? "ponto" : "pontos";
  return `${verb} ${formatPoints(n)} ${noun} para ${prizeTarget(next.prize)}`;
}

const MONTHS = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

/** "2026-12" -> "dezembro de 2026". */
export function formatMonth(month: string): string {
  const [year, mm] = month.split("-");
  const name = MONTHS[Number(mm) - 1];
  return name ? `${name} de ${year}` : month;
}

/** Current calendar month in São Paulo, "YYYY-MM", for the ranking query. */
export function currentMonth(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit" })
    .formatToParts(now);
  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  return `${year}-${month}`;
}

const STATUS_ORDER: Record<Mission["status"], number> = { COMPLETED: 0, ACTIVE: 1, CLAIMED: 2 };

/** Claimable first, then closest to done, then already claimed. */
export function sortMissions(missions: Mission[]): Mission[] {
  return [...missions].sort(
    (a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || progressPercent(b) - progressPercent(a),
  );
}

/** Ranking display name, as the contract shows other couriers: first name and last initial ("Rafael Gomes" -> "Rafael G."). */
export function rankingName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return parts[0] ?? "";
  return `${parts[0]} ${parts[parts.length - 1].charAt(0).toUpperCase()}.`;
}
