// The nine demo scenarios as plain data. Fixture overrides name examples from
// api/fixtures.generated.ts (examples and errorExamples). Live steps call the real operations.
import type { ApiPort, CallOptions, RouteStatusValue, RunContext, Scenario } from "./types";

const STEP: CallOptions = { source: "step" };
const GUARDRAIL_STEP: CallOptions = { source: "step", withoutAuth: true };

/** The seeded in-progress route. The live seed starts it in PICKED_UP. */
const ROUTE_ID = "rt-2026-1210-0042";
/** A route that is available in the seed. Accepting it while ROUTE_ID is in progress returns 409. */
const OTHER_ROUTE_ID = "rt-2026-1210-0043";
/** Route statuses in the order a delivery moves through them. */
const ROUTE_ORDER: readonly string[] = ["ACCEPTED", "ARRIVED_STORE", "PICKED_UP", "DELIVERED"];
/** Mission in the COMPLETED state in the seed data, so a claim succeeds once. */
const COMPLETED_MISSION_ID = "mis_2b8d4e77";
/** Conversation id from the contract examples, used when the briefing returns none (fixture mode). */
const FIXTURE_CONVERSATION_ID = "conv_7f3a9c21";

function statusOf(error: unknown): number | undefined {
  if (typeof error === "object" && error !== null && "status" in error) {
    const status = (error as { status: unknown }).status;
    return typeof status === "number" ? status : undefined;
  }
  return undefined;
}

/** Step helper: the call must fail with `status`. Success or another failure fails the step. */
async function expectStatus(status: number, call: () => Promise<unknown>): Promise<void> {
  try {
    await call();
  } catch (error) {
    if (statusOf(error) === status) return;
    throw error;
  }
  throw new Error(`Esperava HTTP ${status}, mas a requisição foi bem-sucedida`);
}

/**
 * Moves the courier's route to `target`, unless the API already reports it there or past it.
 * In live mode the seed starts the route in PICKED_UP, so the earlier transitions are skipped.
 * Fixture mode never reports a status past the one the scenario has set, so it runs them all.
 */
async function advanceRoute(api: ApiPort, context: RunContext, target: RouteStatusValue): Promise<void> {
  const current = context.routeStatus;
  if (current !== undefined && ROUTE_ORDER.indexOf(current) >= ROUTE_ORDER.indexOf(target)) return;
  await api.updateCurrentRouteStatus({ status: target }, STEP);
  context.routeStatus = target;
}

function statusOfRoute(route: unknown): string | undefined {
  if (typeof route !== "object" || route === null || !("status" in route)) return undefined;
  const status = (route as { status: unknown }).status;
  return typeof status === "string" ? status : undefined;
}

/** Preset helper: a 409 means the state is already in place, which is fine for setup. */
async function tolerateConflict(call: () => Promise<unknown>): Promise<void> {
  try {
    await call();
  } catch (error) {
    if (statusOf(error) === 409) return;
    throw error;
  }
}

function conversationOf(context: RunContext): string {
  return context.routeConversationId ?? FIXTURE_CONVERSATION_ID;
}

export const SCENARIOS: readonly Scenario[] = [
  {
    id: "happy-delivery",
    title: "Entrega sem imprevistos",
    description: "Fique disponível, aceite uma rota, retire o pedido, entregue e confira os ganhos.",
    modes: ["fixture", "live"],
    preset: {},
    steps: [
      {
        screen: "/",
        caption: "Fique disponível para receber rotas",
        overrides: { setAvailability: "online" },
        run: async (api: ApiPort) => {
          await api.setAvailability({ available: true }, STEP);
        },
      },
      {
        screen: "/rotas",
        caption: "Veja as rotas disponíveis",
        run: async (api: ApiPort) => {
          await api.listAvailableRoutes(STEP);
        },
      },
      {
        screen: "/rotas",
        caption: "Aceite a rota",
        overrides: { acceptRoute: "accepted" },
        run: async (api: ApiPort, context: RunContext) => {
          const route = await api.acceptRoute(ROUTE_ID, STEP);
          context.routeStatus = statusOfRoute(route);
        },
      },
      {
        screen: "/rota",
        caption: "Chegue à loja",
        run: async (api: ApiPort, context: RunContext) => {
          await advanceRoute(api, context, "ARRIVED_STORE");
        },
      },
      {
        screen: "/rota",
        caption: "Retire o pedido",
        overrides: { updateCurrentRouteStatus: "pickedUp" },
        run: async (api: ApiPort, context: RunContext) => {
          await advanceRoute(api, context, "PICKED_UP");
        },
      },
      {
        screen: "/rota",
        caption: "Entregue ao cliente",
        overrides: { updateCurrentRouteStatus: "delivered" },
        run: async (api: ApiPort, context: RunContext) => {
          await advanceRoute(api, context, "DELIVERED");
        },
      },
      {
        screen: "/ganhos",
        caption: "Confira os ganhos da semana com esta entrega",
        run: async (api: ApiPort) => {
          await api.getEarnings({ period: "WEEK" }, STEP);
        },
      },
    ],
  },
  {
    id: "assistant-delivery",
    title: "Entrega com assistente de IA",
    description: "Aceite uma rota e consulte os detalhes da entrega com o assistente.",
    modes: ["fixture", "live"],
    preset: {},
    steps: [
      {
        screen: "/rotas",
        caption: "Aceite a rota com assistência",
        run: async (api: ApiPort) => {
          await api.acceptRoute(ROUTE_ID, STEP);
        },
      },
      {
        screen: "/rota",
        caption: "Abra a orientação da rota",
        run: async (api: ApiPort, context: RunContext) => {
          const briefing = await api.startRouteAssistantBriefing(ROUTE_ID, STEP);
          context.routeConversationId = briefing?.conversationId ?? FIXTURE_CONVERSATION_ID;
        },
      },
      {
        screen: "/rota",
        caption: "Pergunte a cor do portão",
        overrides: { askRouteAssistantQuestion: "gateColor" },
        run: async (api: ApiPort, context: RunContext) => {
          await api.askRouteAssistantQuestion(
            ROUTE_ID,
            { conversationId: conversationOf(context), question: "Qual é a cor do portão?" },
            STEP,
          );
        },
      },
      {
        screen: "/rota",
        caption: "Pergunte como encontrar a entrada",
        overrides: { askRouteAssistantQuestion: "entryStreet" },
        run: async (api: ApiPort, context: RunContext) => {
          await api.askRouteAssistantQuestion(
            ROUTE_ID,
            {
              conversationId: conversationOf(context),
              question: "Por onde fica a entrada?",
            },
            STEP,
          );
        },
      },
    ],
  },
  {
    id: "route-conflict",
    title: "Conflito de rotas",
    description: "Tente aceitar uma segunda rota enquanto outra está em andamento e veja o erro 409.",
    modes: ["fixture", "live"],
    preset: {
      overrides: { acceptRoute: "routeInProgress" },
      live: async (api: ApiPort) => {
        await api.setAvailability({ available: true }, STEP);
        await tolerateConflict(() => api.acceptRoute(ROUTE_ID, STEP));
      },
    },
    steps: [
      {
        screen: "/rotas",
        caption: "Veja as rotas disponíveis",
        run: async (api: ApiPort) => {
          await api.listAvailableRoutes(STEP);
        },
      },
      {
        screen: "/rotas",
        caption: "Tente aceitar a rota 0043 enquanto a 0042 está em andamento: 409",
        overrides: { acceptRoute: "routeInProgress" },
        run: async (api: ApiPort) => {
          await expectStatus(409, () => api.acceptRoute(OTHER_ROUTE_ID, STEP));
        },
      },
    ],
  },
  {
    id: "new-courier",
    title: "Novo entregador",
    description: "Confira um perfil sem avaliação e veja as missões iniciais.",
    modes: ["fixture", "live"],
    preset: { overrides: { getMe: "newCourier" } },
    steps: [
      {
        screen: "/perfil",
        caption: "Veja o perfil sem pontuação no modo Exemplos",
        overrides: { getMe: "newCourier" },
        run: async (api: ApiPort) => {
          await api.getMe(STEP);
        },
      },
      {
        screen: "/missoes",
        caption: "Missões iniciais",
        overrides: { listMissions: "threeMissions" },
        run: async (api: ApiPort) => {
          await api.listMissions(STEP);
        },
      },
    ],
  },
  {
    id: "mission-reward",
    title: "Resgate de recompensa",
    description: "Resgate a recompensa de uma missão concluída e tente resgatá-la novamente.",
    modes: ["fixture", "live"],
    preset: {},
    steps: [
      {
        screen: "/missoes",
        caption: "Veja a lista de missões",
        overrides: { listMissions: "threeMissions" },
        run: async (api: ApiPort) => {
          await api.listMissions(STEP);
        },
      },
      {
        screen: "/missoes",
        caption: "Resgate a recompensa da missão concluída",
        overrides: { claimMission: "claimedDailyMission" },
        run: async (api: ApiPort) => {
          await api.claimMission(COMPLETED_MISSION_ID, STEP);
        },
      },
      {
        screen: "/missoes",
        caption: "Tente resgatar novamente: 409 NOT_CLAIMABLE",
        overrides: { claimMission: "notClaimable" },
        run: async (api: ApiPort) => {
          await expectStatus(409, () => api.claimMission(COMPLETED_MISSION_ID, STEP));
        },
      },
    ],
  },
  {
    id: "assistant-guardrails",
    title: "Validações do assistente",
    description: "Confira o erro 422 para mensagem inválida e o erro 401 para requisição sem token.",
    modes: ["fixture", "live"],
    preset: { overrides: { sendAssistantMessage: "invalidMessage" } },
    steps: [
      {
        screen: "/assistente",
        caption: "Mensagem vazia: 422 invalidMessage",
        overrides: { sendAssistantMessage: "invalidMessage" },
        run: async (api: ApiPort) => {
          await expectStatus(422, () =>
            api.sendAssistantMessage({ conversationId: null, text: "" }, STEP),
          );
        },
      },
      {
        screen: "/assistente",
        caption: "Requisição sem token: 401 missingToken",
        overrides: { sendAssistantMessage: "missingToken" },
        run: async (api: ApiPort) => {
          await expectStatus(401, () =>
            api.sendAssistantMessage({ conversationId: null, text: "Cliente não atende" }, GUARDRAIL_STEP),
          );
        },
      },
    ],
  },
  {
    id: "earnings-error",
    title: "Erro na consulta de ganhos",
    description: "Consulte os ganhos com um período inválido e veja o erro 400.",
    modes: ["fixture", "live"],
    preset: {},
    steps: [
      {
        screen: "/ganhos",
        caption: "Período inválido YEAR: 400 invalidPeriod",
        overrides: { getEarnings: "invalidPeriod" },
        run: async (api: ApiPort) => {
          await expectStatus(400, () => api.getEarnings({ period: "YEAR" }, STEP));
        },
      },
    ],
  },
  {
    id: "offline-courier",
    title: "Entregador indisponível",
    description: "Fique indisponível e abra a lista de rotas.",
    modes: ["fixture", "live"],
    preset: { overrides: { setAvailability: "offline" } },
    steps: [
      {
        screen: "/",
        caption: "Fique indisponível",
        overrides: { setAvailability: "offline" },
        run: async (api: ApiPort) => {
          await api.setAvailability({ available: false }, STEP);
        },
      },
      {
        screen: "/rotas",
        caption: "Abra a lista de rotas enquanto estiver indisponível",
        run: async (api: ApiPort) => {
          await api.listAvailableRoutes(STEP);
        },
      },
    ],
  },
  {
    id: "write-recovery",
    title: "Recuperação de gravação",
    description: "Simule uma falha ao registrar uma entrega e confira a recuperação da operação.",
    modes: ["live"],
    requires: "faultInjection",
    preset: {
      live: async (api: ApiPort) => {
        await api.setAvailability({ available: true }, STEP);
        await tolerateConflict(() => api.acceptRoute(ROUTE_ID, STEP));
        await tolerateConflict(() => api.updateCurrentRouteStatus({ status: "ARRIVED_STORE" }, STEP));
        await tolerateConflict(() => api.updateCurrentRouteStatus({ status: "PICKED_UP" }, STEP));
      },
    },
    steps: [
      {
        screen: "/rota",
        caption: "Confirme a entrega com uma falha de gravação simulada",
        run: async (api: ApiPort) => {
          await api.updateCurrentRouteStatus({ status: "DELIVERED" }, STEP);
        },
      },
      {
        screen: "/rota",
        caption: "Consulte a rota depois do reprocessamento",
        run: async (api: ApiPort) => {
          await api.getCurrentRoute(STEP);
        },
      },
    ],
  },
];

export function findScenario(id: string): Scenario | undefined {
  return SCENARIOS.find((scenario) => scenario.id === id);
}
