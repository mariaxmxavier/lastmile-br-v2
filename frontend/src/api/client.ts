// The only HTTP adapter in the app. Screens call `api.<operation>()`.
//
// Mode, chosen at runtime (see setClientMode). Default when unset:
//   NEXT_PUBLIC_API_BASE_URL set   -> live: fetch `${base}${path}` with `Authorization: Bearer demo`.
//   NEXT_PUBLIC_API_BASE_URL unset -> fixture: return a contract example (no network).
// Live mode without NEXT_PUBLIC_API_BASE_URL uses DEFAULT_LIVE_BASE_URL.
//
// Every call emits request events (see requestEvents.ts). Fixture mode can select a named
// contract example per operation with setExampleOverrides; error examples throw ApiError.
import type { operations as AssistantOps } from "./generated/assistant";
import type { operations as DeliveryOps } from "./generated/delivery";
import type { operations as GamificationOps } from "./generated/gamification";
import type { operations as UsersOps } from "./generated/users";
import { operationFixtures } from "./fixtures.generated";
import type { OperationFixture } from "./fixture-types";
import {
  emit,
  nextRequestEventId,
  type ClientMode,
  type RequestEvent,
  type RequestOutcome,
  type RequestSource,
} from "./requestEvents";

type AllOps = UsersOps & DeliveryOps & AssistantOps & GamificationOps;
export type OperationId = keyof AllOps & keyof typeof operationFixtures;

type JsonBody<Op> = Op extends { responses: { 200: { content: { "application/json": infer B } } } }
  ? B
  : Op extends { responses: { 201: { content: { "application/json": infer B } } } }
    ? B
    : never;

type RequestBody<Op> = Op extends { requestBody: { content: { "application/json": infer B } } } ? B : never;

type QueryParams<Op> = Op extends { parameters: { query?: infer Q } } ? NonNullable<Q> : never;

/** Resolved return type; operations without a body (204) resolve to void. */
export type Result<K extends OperationId> = [JsonBody<AllOps[K]>] extends [never]
  ? void
  : JsonBody<AllOps[K]>;

export const DEMO_TOKEN = "demo";
export const API_BASE_URL_ENV = "NEXT_PUBLIC_API_BASE_URL";
export const DEFAULT_LIVE_BASE_URL = "http://127.0.0.1:8000";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export interface CallInput {
  path?: Record<string, string>;
  query?: Record<string, string | number | undefined | null>;
  body?: unknown;
}

export interface CallOptions extends CallInput {
  /** Sends no Authorization header. Used only by the guardrail scenario's 401 step. */
  withoutAuth?: boolean;
  /** Tags the request event; defaults to `screen`. */
  source?: RequestSource;
}

/** Maps an operation id to the name of the example to return in fixture mode. */
export type ExampleOverrides = Partial<Record<OperationId, string>>;

let modeOverride: ClientMode | undefined;
let exampleOverrides: ExampleOverrides = {};

/** Sets the runtime mode. Overrides the default that follows NEXT_PUBLIC_API_BASE_URL. */
export function setClientMode(mode: ClientMode): void {
  modeOverride = mode;
}

/** Returns the mode a call made now would use. */
export function getClientMode(): ClientMode {
  if (modeOverride) return modeOverride;
  return configuredBaseUrl() ? "live" : "fixture";
}

/** Removes the explicit mode so the environment decides again. */
export function clearClientMode(): void {
  modeOverride = undefined;
}

/**
 * Replaces the fixture example overrides. Unknown operations or example names throw, so a
 * typo fails when the scenario is applied instead of silently returning the default.
 */
export function setExampleOverrides(map: ExampleOverrides): void {
  for (const [operationId, name] of Object.entries(map)) {
    if (name === undefined) continue;
    const operation = operationFixtures[operationId];
    if (!operation) throw new Error(`Unknown operation: ${operationId}`);
    if (!hasOwn(operation.examples, name) && !hasOwn(operation.errorExamples, name)) {
      throw new Error(`Unknown example "${name}" for operation ${operationId}`);
    }
  }
  exampleOverrides = { ...map };
}

/** Returns every operation to its default example. */
export function clearExampleOverrides(): void {
  exampleOverrides = {};
}

function hasOwn(record: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

function configuredBaseUrl(): string | undefined {
  // Next.js inlines NEXT_PUBLIC_* at build time; the literal access must stay as written.
  const raw = process.env.NEXT_PUBLIC_API_BASE_URL;
  const trimmed = raw?.trim();
  return trimmed ? trimmed.replace(/\/+$/, "") : undefined;
}

function liveBaseUrl(): string {
  return configuredBaseUrl() ?? DEFAULT_LIVE_BASE_URL;
}

function fillPath(template: string, params: Record<string, string> = {}): string {
  return template.replace(/\{([^}]+)\}/g, (_, name: string) => {
    const value = params[name];
    if (value === undefined) throw new Error(`Missing path parameter: ${name}`);
    return encodeURIComponent(value);
  });
}

function queryString(query: CallInput["query"]): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value === undefined || value === null || value === "") continue;
    search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

function cloneJson(value: unknown): unknown {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function outcomeFor(status: number): RequestOutcome {
  if (status < 400) return "success";
  return status < 500 ? "client_error" : "server_error";
}

/** Builds the ApiError for a non-2xx body, using the shared `{code, message}` shape when present. */
function errorFromBody(status: number, body: unknown, statusText: string): ApiError {
  const fields = typeof body === "object" && body !== null ? (body as { code?: unknown; message?: unknown }) : {};
  const code = typeof fields.code === "string" ? fields.code : `HTTP_${status}`;
  const message = typeof fields.message === "string" ? fields.message : statusText;
  return new ApiError(status, code, message);
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

function requestHeaders(input: CallOptions, hasBody: boolean): Record<string, string> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (!input.withoutAuth) headers.Authorization = `Bearer ${DEMO_TOKEN}`;
  if (hasBody) headers["Content-Type"] = "application/json";
  return headers;
}

/** Headers as they appear in request events: the bearer token never leaves the client. */
function redact(headers: Record<string, string>): Record<string, string> {
  const shown: Record<string, string> = {};
  for (const [name, value] of Object.entries(headers)) {
    shown[name] = name.toLowerCase() === "authorization" ? "Bearer [redacted]" : value;
  }
  return shown;
}

interface Trace {
  finish(fields: Pick<RequestEvent, "status" | "outcome" | "responseBody" | "requestId">): void;
}

function beginTrace(shared: {
  operationId: string;
  service: string;
  method: string;
  path: string;
  mode: ClientMode;
  source: RequestSource;
  requestHeaders: Record<string, string>;
  requestBody: unknown;
}): Trace {
  const id = nextRequestEventId();
  const startedAt = new Date().toISOString();
  const base = {
    id,
    operationId: shared.operationId,
    service: shared.service,
    method: shared.method,
    path: shared.path,
    mode: shared.mode,
    source: shared.source,
    startedAt,
    requestHeaders: shared.requestHeaders,
    requestBody: shared.requestBody,
  };
  emit({ ...base, phase: "started" });
  return {
    finish(fields) {
      emit({ ...base, ...fields, phase: "finished", endedAt: new Date().toISOString() });
    },
  };
}

async function call<K extends OperationId>(operationId: K, input: CallOptions = {}): Promise<Result<K>> {
  const operation: OperationFixture | undefined = operationFixtures[operationId];
  if (!operation) throw new Error(`Unknown operation: ${operationId}`);

  const mode = getClientMode();
  const path = fillPath(operation.path, input.path);
  const hasBody = input.body !== undefined;
  const headers = requestHeaders(input, hasBody);
  const trace = beginTrace({
    operationId,
    service: operation.service,
    method: operation.method,
    path,
    mode,
    source: input.source ?? "screen",
    requestHeaders: redact(headers),
    requestBody: input.body,
  });

  if (mode === "fixture") {
    const name = exampleOverrides[operationId];
    const errorExample = name === undefined ? undefined : operation.errorExamples[name];
    const status = errorExample ? errorExample.status : operation.successStatus;
    const exampleName = name ?? operation.defaultExample;
    const body = errorExample ? errorExample.body : exampleName === null ? undefined : operation.examples[exampleName];
    const responseBody = cloneJson(body);
    trace.finish({ status, outcome: outcomeFor(status), responseBody });
    if (status >= 400) throw errorFromBody(status, responseBody, "");
    return responseBody as Result<K>;
  }

  let response: Response;
  try {
    response = await fetch(`${liveBaseUrl()}${path}${queryString(input.query)}`, {
      method: operation.method,
      headers,
      body: hasBody ? JSON.stringify(input.body) : undefined,
    });
  } catch (error) {
    trace.finish({ outcome: "network_error" });
    throw error;
  }

  const requestId = response.headers.get("X-Request-ID") ?? undefined;
  if (!response.ok) {
    const responseBody = await readJson(response);
    trace.finish({ status: response.status, outcome: outcomeFor(response.status), responseBody, requestId });
    throw errorFromBody(response.status, responseBody, response.statusText);
  }
  if (response.status === 204) {
    trace.finish({ status: 204, outcome: "success", requestId });
    return undefined as Result<K>;
  }
  let responseBody: unknown;
  try {
    responseBody = await response.json();
  } catch (error) {
    // The server answered 2xx with a body that is not JSON; that is a contract failure, not a network one.
    trace.finish({ status: response.status, outcome: "server_error", requestId });
    throw error;
  }
  trace.finish({ status: response.status, outcome: "success", responseBody, requestId });
  return responseBody as Result<K>;
}

export { call };

// Every wrapper forwards CallOptions (source, withoutAuth) into call(). Path, body and query
// set by the wrapper win over the same keys in opts; a query given to the wrapper wins over opts.query.
export const api = {
  getMe: (opts?: CallOptions) => call("getMe", opts),
  setAvailability: (body: RequestBody<AllOps["setAvailability"]>, opts?: CallOptions) =>
    call("setAvailability", { ...opts, body }),
  listAvailableRoutes: (opts?: CallOptions) => call("listAvailableRoutes", opts),
  acceptRoute: (routeId: string, opts?: CallOptions) => call("acceptRoute", { ...opts, path: { routeId } }),
  getCurrentRoute: (opts?: CallOptions) => call("getCurrentRoute", opts),
  updateCurrentRouteStatus: (body: RequestBody<AllOps["updateCurrentRouteStatus"]>, opts?: CallOptions) =>
    call("updateCurrentRouteStatus", { ...opts, body }),
  getEarnings: (query?: QueryParams<AllOps["getEarnings"]>, opts?: CallOptions) =>
    call("getEarnings", { ...opts, query: query ?? opts?.query }),
  listPromotions: (opts?: CallOptions) => call("listPromotions", opts),
  sendAssistantMessage: (body: RequestBody<AllOps["sendAssistantMessage"]>, opts?: CallOptions) =>
    call("sendAssistantMessage", { ...opts, body }),
  startRouteAssistantBriefing: (routeId: string, opts?: CallOptions) =>
    call("startRouteAssistantBriefing", { ...opts, path: { routeId } }),
  askRouteAssistantQuestion: (
    routeId: string,
    body: RequestBody<AllOps["askRouteAssistantQuestion"]>,
    opts?: CallOptions,
  ) => call("askRouteAssistantQuestion", { ...opts, path: { routeId }, body }),
  listMissions: (opts?: CallOptions) => call("listMissions", opts),
  claimMission: (missionId: string, opts?: CallOptions) => call("claimMission", { ...opts, path: { missionId } }),
  listBadges: (opts?: CallOptions) => call("listBadges", opts),
  getLoyalty: (opts?: CallOptions) => call("getLoyalty", opts),
  getRanking: (query: QueryParams<AllOps["getRanking"]>, opts?: CallOptions) =>
    call("getRanking", { ...opts, query: query ?? opts?.query }),
};

export type Api = typeof api;
