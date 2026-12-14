// In-memory event bus for API requests. The client emits one `started` and one `finished`
// event per call; the simulation console subscribes. Nothing is persisted or sent elsewhere.

export type ClientMode = "fixture" | "live";
export type RequestPhase = "started" | "finished";
export type RequestOutcome = "success" | "client_error" | "server_error" | "network_error";
/** `step` for calls made by a guided scenario step, `screen` for every other call. */
export type RequestSource = "screen" | "step";

export interface RequestEvent {
  id: string;
  phase: RequestPhase;
  operationId: string;
  service: string;
  method: string;
  /** Path with path parameters filled in; query string excluded. */
  path: string;
  mode: ClientMode;
  source: RequestSource;
  startedAt: string;
  endedAt?: string;
  status?: number;
  outcome?: RequestOutcome;
  /** Headers as sent. Authorization is always `Bearer [redacted]`. */
  requestHeaders: Record<string, string>;
  requestBody?: unknown;
  responseBody?: unknown;
  /** Value of the `X-Request-ID` response header when the server exposes it. */
  requestId?: string;
}

export type RequestEventListener = (event: RequestEvent) => void;

const listeners = new Set<RequestEventListener>();
let sequence = 0;

/** Subscribes to request events. Returns the function that removes the listener. */
export function subscribe(listener: RequestEventListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Delivers an event to every listener. A throwing listener does not affect the others or the caller. */
export function emit(event: RequestEvent): void {
  for (const listener of [...listeners]) {
    try {
      listener(event);
    } catch (error) {
      console.error("Request event listener failed", error);
    }
  }
}

/** Returns a process-unique id for one request's started and finished events. */
export function nextRequestEventId(): string {
  sequence += 1;
  return `req-${sequence}`;
}
