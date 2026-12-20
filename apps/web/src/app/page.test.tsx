import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CharacterProvider } from "@/components/character-provider";
import Home from "./page";

describe("Home page", () => {
  it("says how to check an item and links to the loot appraisal and helper", () => {
    render(<Home />, { wrapper: CharacterProvider });

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Ctrl+D");
    expect(screen.getByRole("link", { name: "Open the loot appraisal" })).toHaveAttribute(
      "href",
      "/loot",
    );
    expect(screen.getByRole("link", { name: "Set up the helper" })).toHaveAttribute(
      "href",
      "/settings",
    );
  });
});
