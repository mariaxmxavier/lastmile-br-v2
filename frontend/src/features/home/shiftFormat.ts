// Pure formatting for the shift card. Values come from the V2 API; nothing is computed here
// except display text. Unknown values stay unknown and render as a dash, never as zero.
import type { Money } from "../../api/v2";
import { formatBRL } from "../../ui/formatMoney";

/** Money from the API ("91.84") as pt-BR currency. Null (unknown) renders as a dash. */
export function formatMoneyValue(money: Money | null | undefined): string {
  if (!money) return "—";
  return formatBRL(Number(money.amount));
}

/** 200 -> "3 h 20 min", 60 -> "1 h", 45 -> "45 min". */
export function formatWorkingTime(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  if (rest === 0) return `${hours} h`;
  return `${hours} h ${rest} min`;
}

/**
 * Local wall-time ISO strings ("2026-11-01T10:00:00") carry no zone. Read the fields as written,
 * so the shift shows the dataset time and not the viewer's zone.
 * Returns "01/11, 10:00 – 13:20", or null when either bound is unknown.
 */
export function formatShiftPeriod(start: string | null, end: string | null): string | null {
  if (!start || !end) return null;
  const day = `${start.slice(8, 10)}/${start.slice(5, 7)}`;
  return `${day}, ${start.slice(11, 16)} – ${end.slice(11, 16)}`;
}

const UNMEASURED_LABELS: Readonly<Record<string, string>> = {
  contribution_margin: "margem de contribuição",
  incremental_orders: "pedidos incrementais",
  retention_d30: "retenção em 30 dias",
};

/** Business outcomes the comparison cannot measure. Unknown keys are shown as received. */
export function unmeasuredLabel(key: string): string {
  return UNMEASURED_LABELS[key] ?? key;
}

const CLAIM_LABELS: Readonly<Record<string, string>> = {
  synthetic_recorded: "registrado (sintético)",
  synthetic_reported: "declarado (sintético)",
};

export function claimLabel(claimStatus: string): string {
  return CLAIM_LABELS[claimStatus] ?? claimStatus;
}
