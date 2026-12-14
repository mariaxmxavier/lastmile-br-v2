// Display formatting for Perfil. Values come from the contracts; nothing here computes a rule.
import type { Result } from "../../api/client";

export type Courier = Result<"getMe">;
export type Loyalty = Result<"getLoyalty">;
export type BadgeList = Result<"listBadges">;
export type Indicators = Courier["score"]["indicators"];
export type Tier = Loyalty["tier"];

/** Hours online needed before the Score level is calculated (users contract). */
export const SCORE_MIN_HOURS = 28;

const TIME_ZONE = "America/Sao_Paulo";

const decimal = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });

const dayMonth = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", timeZone: TIME_ZONE });
const hourMinute = new Intl.DateTimeFormat("pt-BR", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: TIME_ZONE,
});

export const VEHICLE_LABEL: Record<Courier["vehicle"], string> = { MOTO: "Moto", BIKE: "Bike" };

export const TIER_LABEL: Record<Tier, string> = { NONE: "Sem nível", OURO: "Ouro", DIAMANTE: "Diamante" };

/** "Rafael Gomes" -> "RG". */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + last).toUpperCase();
}

/** "2026-12-09T23:59:00-03:00" -> "09/12 às 23:59" (São Paulo time). */
export function formatUpdatedAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${dayMonth.format(date)} às ${hourMinute.format(date)}`;
}

/** "2026-12-01T00:00:00-03:00" -> "01/12". */
export function formatDayMonth(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return dayMonth.format(date);
}

export function formatNumber(value: number): string {
  return decimal.format(value);
}

export interface IndicatorRow {
  key: keyof Indicators;
  label: string;
  value: string | null;
}

const NO_DATA = null;

/** The five indicators in the order the users contract documents them. */
export function indicatorRows(indicators: Indicators): IndicatorRow[] {
  const percent = (v: number | null) => (v === null ? NO_DATA : `${formatNumber(v)}%`);
  const punctuality = (v: number | null) => {
    if (v === null) return NO_DATA;
    if (v <= 0) return "No horário";
    return `${formatNumber(v)} min de atraso`;
  };
  return [
    { key: "delivered", label: "Pedidos entregues", value: percent(indicators.delivered) },
    { key: "collected", label: "Pedidos coletados", value: percent(indicators.collected) },
    {
      key: "ratings",
      label: "Avaliações",
      value: indicators.ratings === null ? NO_DATA : `${formatNumber(indicators.ratings)} de 5`,
    },
    { key: "punctuality", label: "Pontualidade", value: punctuality(indicators.punctuality) },
    { key: "attendance", label: "Comparecimento", value: percent(indicators.attendance) },
  ];
}
