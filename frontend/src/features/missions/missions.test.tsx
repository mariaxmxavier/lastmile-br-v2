import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { operationFixtures } from "../../api/fixtures.generated";
import { BadgeGrid } from "./BadgeGrid";
import { currentMonth, formatExpiry, formatReward, nextTierText, rankingName } from "./format";
import { loadMissionsScreen } from "./load";
import { MissionList } from "./MissionList";
import { MissionsScreen } from "./MissionsScreen";
import { RankingSection } from "./RankingSection";
import type { Badge, ClaimResult, Mission, Ranking } from "./types";

const missions = (operationFixtures.listMissions.examples.threeMissions as { missions: Mission[] }).missions;
const claimed = operationFixtures.claimMission.examples.claimedDailyMission as ClaimResult;
const badges = (operationFixtures.listBadges.examples.fiveBadgesThreeEarned as { badges: Badge[] }).badges;
const ranking = operationFixtures.getRanking.examples.saoPauloPosition12 as Ranking;

afterEach(cleanup);

describe("missions: mission list", () => {
  it("shows progress, reward and expiry for a mission in progress", () => {
    render(<MissionList initialMissions={missions} claimMission={vi.fn()} />);

    const card = screen.getByRole("article", { name: "Complete 8 entregas" });
    expect(within(card).getByText("4/8")).toBeTruthy();
    expect(within(card).getByText("+R$ 25,00")).toBeTruthy();
    expect(within(card).getByText("Acaba em 13/12, às 23h59")).toBeTruthy();
    expect(within(card).getByRole("progressbar").getAttribute("aria-valuenow")).toBe("50");
    expect(within(card).queryByRole("button", { name: "Resgatar recompensa" })).toBeNull();
  });

  it("formats money and XP rewards", () => {
    expect(formatReward({ kind: "MONEY", amount: 25 })).toBe("+R$ 25,00");
    expect(formatReward({ kind: "XP", amount: 500 })).toBe("+500 XP");
    expect(formatExpiry("2026-12-10T23:59:59-03:00")).toBe("Acaba em 10/12, às 23h59");
  });
});

describe("missions: claim flow", () => {
  it("claims a completed mission, shows the reveal and marks it CLAIMED", async () => {
    const claimMission = vi.fn().mockResolvedValue(claimed);
    render(<MissionList initialMissions={missions} claimMission={claimMission} />);

    const card = screen.getByRole("article", { name: "Faça 3 entregas hoje" });
    await act(async () => {
      fireEvent.click(within(card).getByRole("button", { name: "Resgatar recompensa" }));
    });

    expect(claimMission).toHaveBeenCalledWith("mis_2b8d4e77");
    const reveal = screen.getByRole("dialog", { name: /missão\s*cumprida/i });
    expect(within(reveal).getByText("R$ 8,00")).toBeTruthy();

    fireEvent.click(within(reveal).getByRole("button", { name: "Continuar" }));
    expect(screen.queryByRole("dialog")).toBeNull();

    const after = screen.getByRole("article", { name: "Faça 3 entregas hoje" });
    expect(after.getAttribute("data-status")).toBe("CLAIMED");
    expect(within(after).getByText("Recompensa resgatada")).toBeTruthy();
    expect(within(after).queryByRole("button", { name: "Resgatar recompensa" })).toBeNull();
  });

  it("keeps the mission claimable and explains the failure when the claim fails", async () => {
    const claimMission = vi.fn().mockRejectedValue(new Error("offline"));
    render(<MissionList initialMissions={missions} claimMission={claimMission} />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Resgatar recompensa" }));
    });

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("alert").textContent).toMatch(/Não deu para resgatar/);
    expect(screen.getByRole("button", { name: "Resgatar recompensa" })).toBeTruthy();
  });
});

describe("missions: badges", () => {
  it("shows the unlock condition when a locked badge is tapped", () => {
    render(<BadgeGrid badges={badges} />);

    fireEvent.click(screen.getByRole("button", { name: /Diamante, bloqueado/ }));

    expect(screen.getByText("Alcance o nível Diamante no Fidelidade.")).toBeTruthy();
  });
});

describe("missions: city ranking", () => {
  it("builds the next-tier text from the contract", () => {
    expect(nextTierText(ranking)).toBe("faltam 40 pontos para R$ 1.000,00");
    expect(nextTierText({ ...ranking, nextTier: { prize: "MOTORCYCLE", pointsNeeded: 1 } })).toBe(
      "falta 1 ponto para a moto",
    );
    expect(nextTierText({ ...ranking, nextTier: null })).toMatch(/faixa da moto/);
  });

  it("shows position, next tier, top 10 and the simulado label", () => {
    render(<RankingSection ranking={ranking} />);

    expect(screen.getByText("#12")).toBeTruthy();
    expect(screen.getByText("faltam 40 pontos para R$ 1.000,00")).toBeTruthy();
    expect(screen.getByText("simulado")).toBeTruthy();
    const top = screen.getByRole("list", { name: "Top 10" });
    expect(within(top).getAllByRole("listitem")).toHaveLength(10);
    expect(within(top).getByText("Rafael S.")).toBeTruthy();
  });

  it("shows the courier's own row after an ellipsis when they are below the Top 10", () => {
    render(<RankingSection ranking={ranking} courierName="Rafael Gomes" />);

    expect(screen.getByText("posições omitidas")).toBeTruthy();
    const mine = screen.getByRole("list", { name: "Sua posição no ranking" });
    const row = within(mine).getByRole("listitem");
    expect(row.getAttribute("data-me")).toBe("true");
    expect(within(row).getByText("12")).toBeTruthy();
    expect(within(row).getByText("Rafael G.")).toBeTruthy();
    expect(within(row).getByText("você")).toBeTruthy();
    expect(within(row).getByText("760 pts")).toBeTruthy();
    // The courier is not inside the Top 10 list.
    expect(within(screen.getByRole("list", { name: "Top 10" })).queryByText("Rafael G.")).toBeNull();
  });

  it("highlights the courier inside the Top 10 with no ellipsis row when they are in it", () => {
    const inTop: Ranking = { ...ranking, me: { position: 4, points: 1050, prize: "CASH_1000" } };
    render(<RankingSection ranking={inTop} courierName="Juliana Mendes" />);

    expect(screen.queryByText("posições omitidas")).toBeNull();
    expect(screen.queryByRole("list", { name: "Sua posição no ranking" })).toBeNull();
    const top = screen.getByRole("list", { name: "Top 10" });
    const mine = within(top)
      .getAllByRole("listitem")
      .filter((li) => li.getAttribute("data-me") === "true");
    expect(mine).toHaveLength(1);
    expect(within(mine[0]).getByText("Juliana M.")).toBeTruthy();
  });

  it("shortens the courier name like the other ranking names", () => {
    expect(rankingName("Rafael Gomes")).toBe("Rafael G.");
    expect(rankingName("  Ana Maria de souza ")).toBe("Ana S.");
    expect(rankingName("Rafael")).toBe("Rafael");
  });
});

describe("missions: screen loading", () => {
  it("queries the ranking with the courier's city and the current month", async () => {
    const client = {
      getMe: vi.fn().mockResolvedValue({ city: "São Paulo - SP", name: "Rafael Gomes" }),
      listMissions: vi.fn().mockResolvedValue({ missions }),
      listBadges: vi.fn().mockResolvedValue({ badges }),
      getRanking: vi.fn().mockResolvedValue(ranking),
    };
    const now = new Date("2026-12-10T12:00:00-03:00");

    const data = await loadMissionsScreen(client as never, now);

    expect(client.getRanking).toHaveBeenCalledWith({ city: "São Paulo - SP", month: "2026-12" });
    expect(data.ranking.ok && data.missions.ok && data.badges.ok).toBe(true);
    expect(data.courierName).toBe("Rafael Gomes");
    expect(client.getMe).toHaveBeenCalledTimes(1);
  });

  it("keeps the other sections when one contract fails", async () => {
    const client = {
      getMe: vi.fn().mockResolvedValue({ city: "São Paulo - SP" }),
      listMissions: vi.fn().mockResolvedValue({ missions }),
      listBadges: vi.fn().mockRejectedValue(new Error("boom")),
      getRanking: vi.fn().mockResolvedValue(ranking),
    };

    const data = await loadMissionsScreen(client as never);
    render(<MissionsScreen data={data} claimMission={vi.fn()} />);

    expect(screen.getByText(/Não foi possível carregar seus badges/)).toBeTruthy();
    expect(screen.getByRole("article", { name: "Complete 8 entregas" })).toBeTruthy();
    expect(screen.getByText("#12")).toBeTruthy();
  });

  it("uses São Paulo time for the month boundary", () => {
    expect(currentMonth(new Date("2027-01-01T02:00:00Z"))).toBe("2026-12");
  });
});
