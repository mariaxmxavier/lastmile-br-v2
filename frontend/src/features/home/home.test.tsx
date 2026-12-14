import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const { apiMock } = vi.hoisted(() => ({
  apiMock: {
    getEarnings: vi.fn(),
    setAvailability: vi.fn(),
    listPromotions: vi.fn(),
    listMissions: vi.fn(),
    getRanking: vi.fn(),
  },
}));

vi.mock("../../api/client", () => ({ api: apiMock }));

import { HomeScreen, MASKED_BALANCE } from "./HomeScreen";
import { HIDE_BALANCE_KEY, topMissions, type Mission } from "./useHome";

function mission(id: string, current: number, target: number, status: Mission["status"] = "ACTIVE"): Mission {
  return {
    id,
    title: `Missão ${id}`,
    period: "WEEKLY",
    progress: { current, target },
    reward: { kind: "MONEY", amount: 10 },
    endsAt: "2026-12-13T23:59:59-03:00",
    status,
  };
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  apiMock.getEarnings.mockResolvedValue({ period: "WEEK", total: 110.9, entries: [] });
  apiMock.setAvailability.mockImplementation(async (body: { available: boolean }) => body);
  apiMock.listPromotions.mockResolvedValue({ promotions: [] });
  apiMock.listMissions.mockResolvedValue({
    missions: [mission("a", 1, 10), mission("b", 9, 10), mission("c", 5, 10), mission("d", 7, 10)],
  });
  apiMock.getRanking.mockResolvedValue({
    city: "São Paulo",
    month: "2026-12",
    simulated: true,
    me: { position: 12, points: 760, prize: "CASH_100" },
    nextTier: { prize: "CASH_1000", pointsNeeded: 40 },
    top: [],
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Início (home)", () => {
  it("keeps the balance hidden after re-render once the eye is tapped", async () => {
    const first = render(<HomeScreen />);
    expect(await screen.findByText("R$ 110,90")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Esconder saldo" }));
    expect(screen.getByText(MASKED_BALANCE)).toBeTruthy();
    expect(window.localStorage.getItem(HIDE_BALANCE_KEY)).toBe("true");

    first.unmount();
    render(<HomeScreen />);
    expect(await screen.findByText(MASKED_BALANCE)).toBeTruthy();
    expect(screen.queryByText("R$ 110,90")).toBeNull();
    expect(screen.getByRole("button", { name: "Mostrar saldo" })).toBeTruthy();
  });

  it("calls setAvailability(true) and shows the routes entry point", async () => {
    render(<HomeScreen />);
    const toggle = screen.getByRole("switch");
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    expect(screen.queryByRole("link", { name: /Ver rotas disponíveis/ })).toBeNull();

    await act(async () => {
      fireEvent.click(toggle);
    });

    expect(apiMock.setAvailability).toHaveBeenCalledWith({ available: true });
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    expect(screen.getByText("Disponível")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Ver rotas disponíveis/ }).getAttribute("href")).toBe("/rotas");
  });

  it("stays unavailable and explains when the availability update fails", async () => {
    apiMock.setAvailability.mockRejectedValueOnce(new Error("offline"));
    render(<HomeScreen />);
    await act(async () => {
      fireEvent.click(screen.getByRole("switch"));
    });
    expect(screen.getByRole("switch").getAttribute("aria-checked")).toBe("false");
    expect(screen.getByRole("alert").textContent).toMatch(/Não deu para ficar disponível/);
  });

  it("links the missions summary to Missões and marks the ranking as simulado", async () => {
    render(<HomeScreen />);
    expect(await screen.findByText("Missão b")).toBeTruthy();
    const missionsHeading = screen.getByRole("heading", { name: "Suas missões" });
    const more = missionsHeading.parentElement?.querySelector("a");
    expect(more?.getAttribute("href")).toBe("/missoes");
    expect(await screen.findByText("simulado")).toBeTruthy();
  });

  it("keeps the top 3 missions by progress and drops claimed ones", () => {
    const ids = topMissions([
      mission("a", 1, 10),
      mission("b", 9, 10),
      mission("c", 5, 10),
      mission("d", 10, 10, "CLAIMED"),
      mission("e", 7, 10),
    ]).map((m) => m.id);
    expect(ids).toEqual(["b", "e", "c"]);
  });
});
