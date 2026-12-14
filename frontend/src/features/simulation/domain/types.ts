// Domain types for the simulation console. No React, no fetch, no adapter imports.
// The ApiPort below is structurally satisfied by the app's `api` object from
// `api/client.ts`; the domain never imports that module.

export type ConsoleMode = "fixture" | "live";

/** Who issued a request: a guided step or a plain screen load. */
export type CallSource = "step" | "screen";

export interface CallOptions {
  /** Omit the Authorization header. Only the assistant guardrail scenario uses it. */
  withoutAuth?: boolean;
  /** Tags the request in the dataflow panel. */
  source?: CallSource;
}

/** Operation names a scenario may override with a named example. */
export type ScenarioOperation =
  | "getMe"
  | "setAvailability"
  | "listAvailableRoutes"
  | "acceptRoute"
  | "getCurrentRoute"
  | "updateCurrentRouteStatus"
  | "getEarnings"
  | "listPromotions"
  | "startRouteAssistantBriefing"
  | "askRouteAssistantQuestion"
  | "sendAssistantMessage"
  | "listMissions"
  | "claimMission"
  | "listBadges"
  | "getLoyalty"
  | "getRanking";

/** Operation name to the named example it should return in fixture mode. */
export type OverrideMap = Partial<Record<ScenarioOperation, string>>;

export type RouteStatusValue = "ARRIVED_STORE" | "PICKED_UP" | "DELIVERED";

export interface BriefingResult {
  conversationId?: string;
}

/**
 * The subset of the API the scenarios call. Each method takes CallOptions as its last
 * argument, and every scenario call passes it, so the source tag and withoutAuth reach
 * the request. The app's `api` object satisfies this shape.
 */
export interface ApiPort {
  getMe(options: CallOptions): Promise<unknown>;
  setAvailability(body: { available: boolean }, options: CallOptions): Promise<unknown>;
  listAvailableRoutes(options: CallOptions): Promise<unknown>;
  acceptRoute(routeId: string, options: CallOptions): Promise<unknown>;
  getCurrentRoute(options: CallOptions): Promise<unknown>;
  updateCurrentRouteStatus(body: { status: RouteStatusValue }, options: CallOptions): Promise<unknown>;
  getEarnings(query: { period?: string } | undefined, options: CallOptions): Promise<unknown>;
  startRouteAssistantBriefing(routeId: string, options: CallOptions): Promise<BriefingResult | undefined>;
  askRouteAssistantQuestion(
    routeId: string,
    body: { conversationId: string; question: string },
    options: CallOptions,
  ): Promise<unknown>;
  sendAssistantMessage(body: { conversationId: string | null; text: string }, options: CallOptions): Promise<unknown>;
  listMissions(options: CallOptions): Promise<unknown>;
  claimMission(missionId: string, options: CallOptions): Promise<unknown>;
}

/** Per-run scratch space shared by the preset and the steps of one scenario run. */
export interface RunContext {
  /** Conversation id from the route briefing; falls back to the fixture id when absent. */
  routeConversationId?: string;
  /** Status of the courier's route as last reported by the API, used to skip passed transitions. */
  routeStatus?: string;
}

export interface ScenarioPreset {
  /** Fixture-mode example overrides applied on select. */
  overrides?: OverrideMap;
  /** Live-mode setup calls applied on select. They never reset backend data. */
  live?: (api: ApiPort, context: RunContext) => Promise<void>;
}

export interface ScenarioStep {
  /** Route path of the phone screen to show, such as `/rotas`. */
  screen: string;
  caption: string;
  /** Fixture-mode overrides merged over the preset while this step runs. */
  overrides?: OverrideMap;
  run: (api: ApiPort, context: RunContext) => Promise<void>;
}

export interface Scenario {
  id: string;
  title: string;
  description: string;
  modes: readonly ConsoleMode[];
  /** Backend capability that must be reported by /health, such as `faultInjection`. */
  requires?: string;
  preset: ScenarioPreset;
  steps: readonly ScenarioStep[];
}

export type RunnerStatus = "idle" | "ready" | "running" | "complete" | "failed";

export interface RunnerState {
  scenarioId: string | null;
  /** Index of the next step to run. */
  stepIndex: number;
  status: RunnerStatus;
  /** Message of the last failure, cleared when a step starts. */
  error?: string;
}

export interface Availability {
  enabled: boolean;
  reason?: string;
}
