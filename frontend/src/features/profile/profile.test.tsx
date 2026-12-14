import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { operationFixtures } from "../../api/fixtures.generated";
import type { BadgeList, Courier, Loyalty } from "./format";
import { ProfileScreen } from "./ProfileScreen";
import { ProfileView } from "./ProfileView";

const meExamples = operationFixtures.getMe.examples as Record<string, Courier>;
const loyalty = operationFixtures.getLoyalty.examples.ouroCourier as Loyalty;
const badges = operationFixtures.listBadges.examples.fiveBadgesThreeEarned as BadgeList;

/** Matches an element whose own full text equals `text`, even when split across child nodes. */
function byFullText(text: string) {
  return (_: string, element: Element | null) =>
    element !== null &&
    element.textContent?.replace(/\s+/g, " ").trim() === text &&
    Array.from(element.children).every((child) => child.textContent?.replace(/\s+/g, " ").trim() !== text);
}

afterEach(cleanup);

describe("profile: Score", () => {
  it("shows the level and the indicators for a Score 2 courier", () => {
    render(<ProfileView courier={meExamples.scoreTwo} loyalty={loyalty} badges={badges} />);

    expect(screen.getByRole("heading", { name: "Score 2 de 3" })).toBeTruthy();
    const delivered = screen.getByText("Pedidos entregues").parentElement;
    expect(delivered?.textContent).toBe("Pedidos entregues98%");
    for (const label of ["Pedidos coletados", "Avaliações", "Pontualidade", "Comparecimento"]) {
      expect(screen.getByText(label)).toBeTruthy();
    }
    expect(screen.getByText(/Atualizado em 09\/12 às 23:59/)).toBeTruthy();
  });

  it("shows hours online and no level for a new courier (null Score)", () => {
    render(<ProfileView courier={meExamples.newCourier} loyalty={loyalty} badges={badges} />);

    expect(screen.getByText("12/28h online")).toBeTruthy();
    expect(screen.getByText("Score disponível após 28h online")).toBeTruthy();
    expect(screen.queryByText(/Score \d de 3/)).toBeNull();
    // Indicators still render; unmeasured ones say so instead of a number.
    expect(screen.getByText("Pedidos entregues").parentElement?.textContent).toBe("Pedidos entregues100%");
    expect(screen.getAllByText("Sem dados ainda")).toHaveLength(3);
  });
});

describe("profile: Fidelidade", () => {
  it("shows the tier, the add-on and the progress to Diamante", () => {
    render(<ProfileView courier={meExamples.scoreTwo} loyalty={loyalty} badges={badges} />);

    expect(screen.getByRole("heading", { name: "Fidelidade Ouro" })).toBeTruthy();
    expect(screen.getByText(byFullText("+R$ 1,00 por entrega"))).toBeTruthy();
    expect(screen.getByText(byFullText("620/850 entregas para Diamante"))).toBeTruthy();
    expect(screen.getByText(byFullText("9/13 semanas com Score 3 · mínimo 8"))).toBeTruthy();
  });

  it("shows the top tier without a next target", () => {
    const diamante: Loyalty = { ...loyalty, tier: "DIAMANTE", addOnPerDelivery: 1.1, deliveries3m: 900, next: null };
    render(<ProfileView courier={meExamples.scoreTwo} loyalty={diamante} badges={badges} />);

    expect(screen.getByRole("heading", { name: "Fidelidade Diamante" })).toBeTruthy();
    expect(screen.getByText(byFullText("+R$ 1,10 por entrega"))).toBeTruthy();
    expect(screen.getByText("Você está no nível máximo.")).toBeTruthy();
  });
});

describe("profile: badges", () => {
  it("links the badges row to the Missões badges section with the earned count", () => {
    render(<ProfileView courier={meExamples.scoreTwo} loyalty={loyalty} badges={badges} />);

    const link = screen.getByRole("link", { name: /Conquistas/ });
    expect(link.getAttribute("href")).toBe("/missoes#badges");
    expect(link.textContent).toContain("3 de 5 conquistadas");
  });
});

describe("profile: screen", () => {
  it("loads the contract examples through the api client", async () => {
    delete process.env.NEXT_PUBLIC_API_BASE_URL;
    render(<ProfileScreen />);

    await waitFor(() => expect(screen.getByRole("heading", { name: "Rafael Gomes" })).toBeTruthy());
    expect(screen.getByText(byFullText("620/850 entregas para Diamante"))).toBeTruthy();
  });
});
