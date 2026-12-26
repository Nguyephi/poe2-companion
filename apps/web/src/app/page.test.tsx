import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CharacterProvider } from "@/components/character-provider";
import Home from "./page";

describe("Home page", () => {
  it("says how to check an item and links to the loot appraisal and helper", () => {
    render(<Home />, { wrapper: CharacterProvider });

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("F8");
    expect(screen.getByRole("link", { name: "Open the loot appraisal" })).toHaveAttribute(
      "href",
      "/loot",
    );
    expect(screen.getByRole("link", { name: "Set up the helper" })).toHaveAttribute(
      "href",
      "/settings",
    );
  });

  it("explains where to get PoB2 and how to bring a character from it", () => {
    render(<Home />, { wrapper: CharacterProvider });

    const guide = screen.getByRole("region", { name: "Get your character from PoB2" });
    expect(within(guide).getByRole("link", { name: /official download page/ })).toHaveAttribute(
      "href",
      "https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/releases",
    );
    expect(guide).toHaveTextContent("Authorize with Path of Exile");
    expect(guide).toHaveTextContent("we do not see your account or password");
    expect(screen.getByRole("link", { name: "New to PoB2?" })).toHaveAttribute("href", "/#pob2");
  });

  it("lists the pages in the menu's order", () => {
    render(<Home />, { wrapper: CharacterProvider });
    const names = ["Build Planner", "Loot appraisal", "Equipped gear"];
    const headings = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(headings.filter((name) => names.includes(name ?? ""))).toEqual(names);
  });
});
