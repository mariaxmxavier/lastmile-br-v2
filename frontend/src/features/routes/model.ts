// Route view model: the step machine and display helpers. No HTTP here.
import type { components } from "../../api/generated/delivery";
import { formatBRL } from "../../ui/formatMoney";

export type Route = components["schemas"]["Route"];
export type CurrentRoute = components["schemas"]["CurrentRoute"];
export type RouteStatus = components["schemas"]["RouteStatus"];
export type RouteBreakdown = components["schemas"]["RouteBreakdown"];
export type Stop = components["schemas"]["Stop"];
export type NextStatus = Exclude<RouteStatus, "ACCEPTED">;

export const TOTAL_STEPS = 3;

interface StepInfo {
  /** 1-based step shown as "Passo n de 3". */
  number: number;
  /** Status sent when the courier taps the button. */
  next: NextStatus;
  /** Button label, named after the action the courier confirms. */
  action: string;
  /** What to do right now, in the app's voice. */
  instruction: string;
  /** Which stop the step is about. */
  focus: Stop["kind"];
}

const STEPS: Record<Exclude<RouteStatus, "DELIVERED">, StepInfo> = {
  ACCEPTED: {
    number: 1,
    next: "ARRIVED_STORE",
    action: "Cheguei na loja",
    instruction: "Vá até a loja para retirar o pedido",
    focus: "STORE",
  },
  ARRIVED_STORE: {
    number: 2,
    next: "PICKED_UP",
    action: "Saí da loja",
    instruction: "Confira o pedido e saia para a entrega",
    focus: "STORE",
  },
  PICKED_UP: {
    number: 3,
    next: "DELIVERED",
    action: "Entregue",
    instruction: "Leve o pedido até o cliente",
    focus: "CUSTOMER",
  },
};

export function stepFor(status: RouteStatus): StepInfo | null {
  return status === "DELIVERED" ? null : STEPS[status];
}

/** Steps already completed for a status: ACCEPTED 0 … DELIVERED 3. */
export function stepsDone(status: RouteStatus): number {
  return status === "DELIVERED" ? TOTAL_STEPS : STEPS[status].number - 1;
}

/**
 * Applies a successful status call. The response is trusted when it echoes the
 * requested status; fixture mode always answers with one canned example, so the
 * requested status is applied over the route we already hold.
 */
export function applyStatus(current: CurrentRoute, requested: NextStatus, response: CurrentRoute): CurrentRoute {
  const base = response.status === requested ? response : { ...current, status: requested };
  if (requested !== "DELIVERED" || base.breakdown) return base;
  return { ...base, breakdown: response.breakdown ?? breakdownOf(current) };
}

/** Display-only fallback when a DELIVERED response carries no breakdown. */
export function breakdownOf(route: Pick<CurrentRoute, "value" | "promo" | "loyaltyAddOn">): RouteBreakdown {
  const promo = route.promo ?? 0;
  const loyalty = route.loyaltyAddOn ?? 0;
  const total = Math.round((route.value + promo + loyalty) * 100) / 100;
  return { base: route.value, promo, loyalty, total };
}

const kmFormatter = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });

/** "R$ 10,50 • 4 km em 15 min" */
export function routeHeadline(route: Pick<Route, "value" | "distanceKm" | "etaMin">): string {
  return `${formatBRL(route.value)} • ${kmFormatter.format(route.distanceKm)} km em ${route.etaMin} min`;
}

/** "Promo R$4,00", as the courier app writes it. */
export function promoLabel(amount: number): string {
  return `Promo ${formatBRL(amount).replace("R$ ", "R$")}`;
}

/** "+R$ 1,10 Fidelidade" */
export function loyaltyLabel(amount: number): string {
  return `+${formatBRL(amount)} Fidelidade`;
}
