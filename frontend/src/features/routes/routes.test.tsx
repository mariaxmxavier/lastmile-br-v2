import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, api } from "../../api/client";
import { operationFixtures } from "../../api/fixtures.generated";
import { AvailableRoutes, ROUTE_TAKEN_MESSAGE } from "./AvailableRoutes";
import { RouteInProgress } from "./RouteInProgress";
import { readCurrentRoute, saveCurrentRoute } from "./handoff";
import { applyStatus, loyaltyLabel, promoLabel, routeHeadline, type CurrentRoute, type Route } from "./model";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/rotas",
}));

const routes = (operationFixtures.listAvailableRoutes.examples.saoPauloRoutes as { routes: Route[] }).routes;
const accepted = operationFixtures.acceptRoute.examples.accepted as CurrentRoute;
const delivered = operationFixtures.updateCurrentRouteStatus.examples.delivered as CurrentRoute;

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

beforeEach(() => {
  push.mockReset();
  window.sessionStorage.clear();
});

afterEach(() => {
  cleanup();
  delete process.env.NEXT_PUBLIC_API_BASE_URL;
  vi.restoreAllMocks();
});

describe("route card copy", () => {
  it("formats a R$10,50 route with a R$4,00 promo for a Diamante courier", () => {
    expect(routeHeadline({ value: 10.5, distanceKm: 4, etaMin: 15 })).toBe("R$ 10,50 • 4 km em 15 min");
    expect(promoLabel(4)).toBe("Promo R$4,00");
    expect(loyaltyLabel(1.1)).toBe("+R$ 1,10 Fidelidade");
  });
});

describe("Rotas disponíveis", () => {
  it("lists routes with value, promo pill, Fidelidade add-on and Gerar rota", async () => {
    vi.spyOn(api, "listAvailableRoutes").mockResolvedValue({ routes: clone(routes) });
    render(<AvailableRoutes />);

    expect(await screen.findByText("R$ 10,50 • 4 km em 15 min")).toBeTruthy();
    expect(screen.getByText("Promo R$4,00")).toBeTruthy();
    // Both routes in the fixture carry the OURO add-on of R$ 1,00.
    expect(screen.getAllByText("+R$ 1,00 Fidelidade")).toHaveLength(2);
    expect(screen.getByText("Miró Gastronomia")).toBeTruthy();
    // The second route has no promo: exactly one pill on the page.
    expect(screen.getAllByText(/^Promo /)).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Gerar rota" })).toHaveLength(2);
  });

  it("shows 'Essa rota já foi pega' and refetches the list when acceptance returns 409", async () => {
    const list = vi
      .spyOn(api, "listAvailableRoutes")
      .mockResolvedValueOnce({ routes: clone(routes) })
      .mockResolvedValueOnce({ routes: clone(routes.slice(1)) });
    const acceptRoute = vi
      .spyOn(api, "acceptRoute")
      .mockRejectedValue(new ApiError(409, "ROUTE_TAKEN", "Route already taken"));
    render(<AvailableRoutes />);

    const [first] = await screen.findAllByRole("button", { name: "Gerar rota" });
    fireEvent.click(first);

    expect(await screen.findByText(ROUTE_TAKEN_MESSAGE)).toBeTruthy();
    expect(acceptRoute).toHaveBeenCalledWith(routes[0].id);
    await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByText("R$ 10,50 • 4 km em 15 min")).toBeNull());
    expect(screen.getAllByRole("button", { name: "Gerar rota" })).toHaveLength(1);
    expect(push).not.toHaveBeenCalled();
  });

  it("opens the existing route when the courier already holds a different route", async () => {
    const list = vi.spyOn(api, "listAvailableRoutes").mockResolvedValue({ routes: clone(routes) });
    vi.spyOn(api, "acceptRoute").mockRejectedValue(
      new ApiError(409, "ROUTE_IN_PROGRESS", "Você já tem uma rota em andamento."),
    );
    render(<AvailableRoutes />);

    fireEvent.click((await screen.findAllByRole("button", { name: "Gerar rota" }))[0]);

    await waitFor(() => expect(push).toHaveBeenCalledWith("/rota"));
    expect(list).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(ROUTE_TAKEN_MESSAGE)).toBeNull();
  });

  it("opens Rota em andamento after a successful acceptance", async () => {
    vi.spyOn(api, "listAvailableRoutes").mockResolvedValue({ routes: clone(routes) });
    vi.spyOn(api, "acceptRoute").mockResolvedValue(clone(accepted));
    render(<AvailableRoutes />);

    const [first] = await screen.findAllByRole("button", { name: "Gerar rota" });
    fireEvent.click(first);

    await waitFor(() => expect(push).toHaveBeenCalledWith("/rota"));
    expect(readCurrentRoute()?.status).toBe("ACCEPTED");
  });
});

describe("Rota em andamento step machine", () => {
  it("reloads the active route from HTTP in connected mode instead of using a stale handoff", async () => {
    process.env.NEXT_PUBLIC_API_BASE_URL = "http://api.test";
    saveCurrentRoute({ ...clone(accepted), status: "ACCEPTED" });
    const serverRoute = { ...clone(accepted), status: "ARRIVED_STORE" as const };
    const load = vi.spyOn(api, "getCurrentRoute").mockResolvedValue(serverRoute);
    render(<RouteInProgress />);

    expect(await screen.findByText("Passo 2 de 3")).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("surfaces a connected route reload failure without showing the cached route", async () => {
    process.env.NEXT_PUBLIC_API_BASE_URL = "http://api.test";
    saveCurrentRoute(clone(accepted));
    vi.spyOn(api, "getCurrentRoute").mockRejectedValue(new Error("offline"));
    render(<RouteInProgress />);

    expect(await screen.findByText("Não deu para carregar sua rota")).toBeTruthy();
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.queryByText("Passo 1 de 3")).toBeNull();
  });

  it("opens route guidance with the active route id", async () => {
    saveCurrentRoute(clone(accepted));
    render(<RouteInProgress />);

    fireEvent.click(await screen.findByRole("button", { name: "Perguntar sobre esta rota" }));

    expect(push).toHaveBeenCalledWith(`/assistente?routeId=${encodeURIComponent(accepted.id)}`);
  });

  it("sends statuses in order, relabels the button, and ends on the earnings breakdown", async () => {
    saveCurrentRoute(clone(accepted));
    // Fixture mode answers every status call with the same canned example.
    const fixtureAnswer = operationFixtures.updateCurrentRouteStatus.examples.pickedUp as CurrentRoute;
    const update = vi
      .spyOn(api, "updateCurrentRouteStatus")
      .mockResolvedValueOnce(clone(fixtureAnswer))
      .mockResolvedValueOnce(clone(fixtureAnswer))
      .mockResolvedValueOnce(clone(delivered));
    render(<RouteInProgress />);

    expect(await screen.findByText("Passo 1 de 3")).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Cheguei na loja" }));
    });

    expect(await screen.findByRole("button", { name: "Saí da loja" })).toBeTruthy();
    expect(screen.getByText("Passo 2 de 3")).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Saí da loja" }));
    });

    expect(await screen.findByRole("button", { name: "Entregue" })).toBeTruthy();
    expect(screen.getByText("Passo 3 de 3")).toBeTruthy();
    expect(screen.getByRole("list", { name: "2 de 3 passos concluídos" })).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Entregue" }));
    });

    expect(update.mock.calls.map(([body]) => body.status)).toEqual(["ARRIVED_STORE", "PICKED_UP", "DELIVERED"]);
    expect(await screen.findByText("Voltar ao início")).toBeTruthy();
    expect(screen.getByText("R$ 10,50")).toBeTruthy();
    expect(screen.getByText("+R$ 4,00")).toBeTruthy();
    expect(screen.getByText("+R$ 1,00")).toBeTruthy();
    expect(screen.getByText("R$ 15,50")).toBeTruthy();
    expect(screen.getByText("Fidelidade")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Voltar ao início" }));
    expect(push).toHaveBeenCalledWith("/");
    expect(readCurrentRoute()).toBeNull();
  });

  it("keeps the step and offers a retry when a status call fails", async () => {
    saveCurrentRoute(clone(accepted));
    vi.spyOn(api, "updateCurrentRouteStatus").mockRejectedValue(new ApiError(500, "HTTP_500", "boom"));
    render(<RouteInProgress />);

    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "Cheguei na loja" }));
    });

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Cheguei na loja" })).toBeTruthy();
    expect(screen.getByText("Passo 1 de 3")).toBeTruthy();
  });

  it("falls back to the route's own amounts when a DELIVERED answer has no breakdown", () => {
    const route: CurrentRoute = { ...clone(accepted), status: "PICKED_UP" };
    const result = applyStatus(route, "DELIVERED", clone(accepted));
    expect(result.status).toBe("DELIVERED");
    expect(result.breakdown).toEqual({ base: 10.5, promo: 4, loyalty: 1, total: 15.5 });
  });
});
