import { afterEach, describe, expect, it, vi } from "vitest";
import { emit, subscribe, type RequestEvent } from "./requestEvents";

function event(id: string): RequestEvent {
  return {
    id,
    phase: "started",
    operationId: "getMe",
    service: "users",
    method: "GET",
    path: "/users/v1.0/me",
    mode: "fixture",
    source: "screen",
    startedAt: "2026-12-10T12:00:00.000Z",
    requestHeaders: { Accept: "application/json", Authorization: "Bearer [redacted]" },
  };
}

describe("request event bus", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("delivers emitted events to every subscriber", () => {
    const first = vi.fn();
    const second = vi.fn();
    const unsubscribeFirst = subscribe(first);
    const unsubscribeSecond = subscribe(second);

    emit(event("a"));

    expect(first).toHaveBeenCalledWith(expect.objectContaining({ id: "a" }));
    expect(second).toHaveBeenCalledWith(expect.objectContaining({ id: "a" }));
    unsubscribeFirst();
    unsubscribeSecond();
  });

  it("stops delivering to a listener after unsubscribe", () => {
    const listener = vi.fn();
    const unsubscribe = subscribe(listener);

    unsubscribe();
    emit(event("b"));

    expect(listener).not.toHaveBeenCalled();
  });

  it("keeps delivering to other listeners when one listener throws", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const broken = subscribe(() => {
      throw new Error("listener failure");
    });
    const healthy = vi.fn();
    const unsubscribeHealthy = subscribe(healthy);

    expect(() => emit(event("c"))).not.toThrow();
    expect(healthy).toHaveBeenCalledWith(expect.objectContaining({ id: "c" }));

    broken();
    unsubscribeHealthy();
  });

  it("does nothing when no listener is subscribed", () => {
    expect(() => emit(event("d"))).not.toThrow();
  });
});
