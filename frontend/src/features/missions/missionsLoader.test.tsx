import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { MissionsLoader } from "./MissionsLoader";

afterEach(cleanup);

describe("missions: browser loading", () => {
  it("renders missions, badges and ranking after loading on the client", async () => {
    render(<MissionsLoader />);

    expect(await screen.findByRole("article", { name: "Complete 8 entregas" })).toBeTruthy();
    expect(screen.queryByText(/Não foi possível carregar/)).toBeNull();
    expect(screen.getByRole("list", { name: "Top 10" })).toBeTruthy();
  });
});
