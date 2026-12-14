import { formatBRL } from "../../ui/formatMoney";

const dayMonth = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  timeZone: "America/Sao_Paulo",
});

const hourMinute = new Intl.DateTimeFormat("pt-BR", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "America/Sao_Paulo",
});

/** "2026-12-13T23:59:59-03:00" -> "Acaba em 13/12, às 23h59" (the app's wording). */
export function formatEndsAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const [hour, minute] = hourMinute.format(date).split(":");
  return `Acaba em ${dayMonth.format(date)}, às ${hour}h${minute}`;
}

/** Whole reais drop the cents, as in "Ganhe até R$ 30". */
export function formatBRLShort(value: number): string {
  const full = formatBRL(value);
  return Number.isInteger(value) ? full.replace(/,00$/, "") : full;
}

/** Current calendar month as YYYY-MM in São Paulo time. */
export function currentMonth(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    timeZone: "America/Sao_Paulo",
  }).formatToParts(now);
  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  return `${year}-${month}`;
}

export function formatPoints(points: number): string {
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 }).format(points);
}
