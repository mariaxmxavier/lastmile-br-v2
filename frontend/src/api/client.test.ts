import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  api,
  call,
  clearClientMode,
  clearExampleOverrides,
  getClientMode,
  setClientMode,
  setExampleOverrides,
} from "./client";
import { operationFixtures } from "./fixtures.generated";
import { subscribe, type RequestEvent } from "./requestEvents";

const BASE_ENV = "NEXT_PUBLIC_API_BASE_URL";

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("api client mode switch", () => {
  beforeEach(() => {
    delete process.env[BASE_ENV];
  });

  afterEach(() => {
    delete process.env[BASE_ENV];
    vi.unstubAllGlobals();
  });

  it("returns the default fixture and makes no network call when the base URL is unset", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const me = await api.getMe();

    const fixture = operationFixtures.getMe;
    expect(fixture.defaultExample).not.toBeNull();
    expect(me).toEqual(fixture.examples[fixture.defaultExample as string]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fetches the contract path with the bearer token when the base URL is set", async () => {
    process.env[BASE_ENV] = "http://api.test/";
    const body = operationFixtures.getMe.examples.newCourier;
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, body));
    vi.stubGlobal("fetch", fetchMock);

    const me = await api.getMe();

    expect(me).toEqual(body);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://api.test/users/v1.0/me",
      expect.objectContaining({
        method: "GET",
        headers: expect.objectContaining({ Authorization: "Bearer demo" }),
      }),
    );
  });

  it("sends query parameters in fetch mode", async () => {
    process.env[BASE_ENV] = "http://api.test";
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, operationFixtures.getEarnings.examples.weekAllSources));
    vi.stubGlobal("fetch", fetchMock);

    await api.getEarnings({ period: "WEEK" });

    expect(fetchMock.mock.calls[0][0]).toBe("http://api.test/financial/v1.0/earnings?period=WEEK");
  });

  it("throws ApiError with status, code and message from the shared error body", async () => {
    process.env[BASE_ENV] = "http://api.test";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(jsonResponse(404, { code: "ROUTE_NOT_FOUND", message: "Rota não encontrada." })),
    );

    const error = await api.acceptRoute("rt-missing").catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 404, code: "ROUTE_NOT_FOUND", message: "Rota não encontrada." });
  });

  it("posts route briefing and questions to the contracted route paths", async () => {
    process.env[BASE_ENV] = "http://api.test";
    const briefing = { conversationId: "routeconv_1", status: "answered", message: "Portão azul", replayed: false };
    const answer = { conversationId: "routeconv_1", status: "answered", message: "O portão é azul." };
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse(200, briefing)).mockResolvedValueOnce(jsonResponse(200, answer));
    vi.stubGlobal("fetch", fetchMock);

    await api.startRouteAssistantBriefing("rt-2026-1210-0042");
    await api.askRouteAssistantQuestion("rt-2026-1210-0042", {
      conversationId: "routeconv_1",
      question: "Qual a cor do portão?",
    });

    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "http://api.test/assistant/v1.0/routes/rt-2026-1210-0042/briefing",
      "http://api.test/assistant/v1.0/routes/rt-2026-1210-0042/questions",
    ]);
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ method: "POST" });
    expect(fetchMock.mock.calls[1]?.[1]).toMatchObject({
      method: "POST",
      body: JSON.stringify({ conversationId: "routeconv_1", question: "Qual a cor do portão?" }),
    });
  });

  it("resolves a 204 response to undefined in fetch mode", async () => {
    process.env[BASE_ENV] = "http://api.test";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 204 })));

    await expect(api.getCurrentRoute()).resolves.toBeUndefined();
  });
});

describe("api client request events", () => {
  let events: RequestEvent[];
  let unsubscribe: () => void;

  beforeEach(() => {
    delete process.env[BASE_ENV];
    clearClientMode();
    clearExampleOverrides();
    events = [];
    unsubscribe = subscribe((event) => events.push(event));
  });

  afterEach(() => {
    unsubscribe();
    delete process.env[BASE_ENV];
    clearClientMode();
    clearExampleOverrides();
    vi.unstubAllGlobals();
  });

  it("emits one started and one finished event for a fixture call without touching fetch", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await api.getMe();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(events).toHaveLength(2);
    const [started, finished] = events;
    expect(started).toMatchObject({ phase: "started", operationId: "getMe", mode: "fixture", source: "screen" });
    expect(finished).toMatchObject({
      phase: "finished",
      id: started.id,
      operationId: "getMe",
      mode: "fixture",
      status: 200,
      outcome: "success",
    });
    expect(finished.endedAt).toBeDefined();
  });

  it("returns the selected error example as ApiError and emits a client_error event", async () => {
    setExampleOverrides({ acceptRoute: "routeTaken" });
    const contractBody = operationFixtures.acceptRoute.errorExamples.routeTaken.body as {
      code: string;
      message: string;
    };

    const error = await api.acceptRoute("rt-2026-1210-0042").catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 409,
      code: contractBody.code,
      message: contractBody.message,
    });
    const finished = events.find((event) => event.phase === "finished");
    expect(finished).toMatchObject({ status: 409, outcome: "client_error", operationId: "acceptRoute" });
  });

  it("reads the request id and redacts the bearer token on live calls", async () => {
    process.env[BASE_ENV] = "http://api.test";
    const body = operationFixtures.getMe.examples.newCourier;
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify(body), {
          status: 201,
          headers: { "content-type": "application/json", "X-Request-ID": "r1" },
        }),
      ),
    );

    await api.getMe();

    const finished = events.find((event) => event.phase === "finished");
    expect(finished).toMatchObject({
      requestId: "r1",
      mode: "live",
      status: 201,
      outcome: "success",
      requestHeaders: expect.objectContaining({ Authorization: "Bearer [redacted]" }),
    });
    expect(JSON.stringify(events)).not.toContain("Bearer demo");
  });

  it("emits a network_error event and rethrows when fetch rejects", async () => {
    process.env[BASE_ENV] = "http://api.test";
    const failure = new TypeError("fetch failed");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(failure));

    await expect(api.getMe()).rejects.toBe(failure);

    const finished = events.find((event) => event.phase === "finished");
    expect(finished).toMatchObject({ outcome: "network_error", operationId: "getMe" });
    expect(finished?.status).toBeUndefined();
  });

  it("rethrows a non-JSON 2xx body and emits a server_error event", async () => {
    process.env[BASE_ENV] = "http://api.test";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html>", { status: 200 })));

    await expect(api.getMe()).rejects.toBeInstanceOf(SyntaxError);

    const finished = events.find((event) => event.phase === "finished");
    expect(finished).toMatchObject({ status: 200, outcome: "server_error" });
  });

  it("omits the Authorization header when withoutAuth is requested", async () => {
    process.env[BASE_ENV] = "http://api.test";
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ code: "UNAUTHORIZED", message: "Não autorizado." }), {
        status: 401,
        headers: { "content-type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(call("getMe", { withoutAuth: true })).rejects.toBeInstanceOf(ApiError);

    const init = fetchMock.mock.calls[0]?.[1] as { headers: Record<string, string> };
    expect(init.headers).not.toHaveProperty("Authorization");
    const finished = events.find((event) => event.phase === "finished");
    expect(finished).toMatchObject({ status: 401, outcome: "client_error" });
    expect(finished?.requestHeaders).not.toHaveProperty("Authorization");
  });

  it("forwards source from the api wrappers to the request event", async () => {
    vi.stubGlobal("fetch", vi.fn());

    await api.acceptRoute("rt-2026-1210-0042", { source: "step" });

    expect(events[0]).toMatchObject({ phase: "started", operationId: "acceptRoute", source: "step" });
  });

  it("forwards withoutAuth from the api wrappers so no Authorization header is sent", async () => {
    process.env[BASE_ENV] = "http://api.test";
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ code: "UNAUTHORIZED", message: "Não autorizado." }), {
        status: 401,
        headers: { "content-type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      api.sendAssistantMessage({ conversationId: null, text: "Cliente não atende" }, { withoutAuth: true }),
    ).rejects.toBeInstanceOf(ApiError);

    const init = fetchMock.mock.calls[0]?.[1] as { headers: Record<string, string> };
    expect(init.headers).not.toHaveProperty("Authorization");
  });

  it("defaults to fixture mode without an env var and to live mode with one", () => {
    expect(getClientMode()).toBe("fixture");
    process.env[BASE_ENV] = "http://api.test";
    expect(getClientMode()).toBe("live");
  });

  it("uses the local API address in live mode when the base URL is unset", async () => {
    setClientMode("live");
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, operationFixtures.getMe.examples.newCourier));
    vi.stubGlobal("fetch", fetchMock);

    await api.getMe();

    expect(fetchMock.mock.calls[0]?.[0]).toBe("http://127.0.0.1:8000/users/v1.0/me");
  });

  it("ignores example overrides in live mode", async () => {
    process.env[BASE_ENV] = "http://api.test";
    setExampleOverrides({ getMe: "newCourier" });
    const fixture = operationFixtures.getMe;
    const serverBody = fixture.examples[fixture.defaultExample as string];
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, serverBody));
    vi.stubGlobal("fetch", fetchMock);

    await expect(api.getMe()).resolves.toEqual(serverBody);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("rejects an override that names an example the operation does not have", () => {
    expect(() => setExampleOverrides({ getMe: "routeTaken" })).toThrow(/routeTaken/);
    expect(() => setExampleOverrides({ noSuchOperation: "x" } as never)).toThrow(/noSuchOperation/);
  });

  it("returns to the default example after overrides are cleared", async () => {
    setExampleOverrides({ getMe: "newCourier" });
    clearExampleOverrides();

    const me = await api.getMe();

    const fixture = operationFixtures.getMe;
    expect(me).toEqual(fixture.examples[fixture.defaultExample as string]);
  });
});
