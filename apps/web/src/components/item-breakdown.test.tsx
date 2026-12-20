import { parseItem } from "@poe2/items";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ItemBreakdown } from "./item-breakdown";

const item = (rarity: string, extra = "") =>
  parseItem(`Item Class: Daggers
Rarity: ${rarity}
Carrion Stinger
Crone Knife
--------
Attacks per Second: 1.80
--------
Requires: Level 15, 9 Dex
--------
Item Level: 8
--------
{ Implicit Modifier }
+10 to Dexterity
--------
{ Suffix Modifier "of the Mongoose" (Tier: 8) — Attribute }
+6(5-8) to Strength${extra}`);

const show = (rarity: string, extra?: string) =>
  render(<ItemBreakdown item={item(rarity, extra)} />).container;

const banner = (container: HTMLElement) => container.querySelector(".tooltip-banner")!;

describe("item tooltip", () => {
  it.each(["Normal", "Magic", "Rare", "Unique"])("tints the banner for a %s item", (rarity) => {
    const container = show(rarity);

    expect(banner(container)).toHaveAttribute("data-rarity", rarity);
    expect(banner(container)).toContainElement(screen.getByRole("heading", { level: 2 }));
    // Colour alone does not carry the rarity.
    expect(screen.getByText(`${rarity} item`)).toHaveClass("sr-only");
  });

  it.each(["Rare", "Unique"])("shows the base type under the name of a %s item", (rarity) => {
    expect(banner(show(rarity))).toHaveTextContent("Crone Knife");
  });

  it.each(["Normal", "Magic"])("shows only the name of a %s item in the banner", (rarity) => {
    expect(banner(show(rarity))).not.toHaveTextContent("Crone Knife");
  });

  it("shows property names in grey with their values in white", () => {
    show("Rare");

    expect(screen.getByText("Attacks per Second:")).toHaveClass("text-muted");
    expect(screen.getByText("1.80")).toHaveClass("text-foreground");
  });

  it("shows requirements and item level in grey, and modifiers in the magic blue", () => {
    show("Rare");

    expect(screen.getByText("Requires: Level 15, 9 Dex")).toHaveClass("text-muted");
    expect(screen.getByText("Item Level: 8")).toHaveClass("text-muted");
    for (const line of ["+10 to Dexterity", "+6 to Strength"]) {
      expect(screen.getByText(line)).toHaveClass("text-rarity-magic");
    }
    expect(screen.getByText("Suffix · of the Mongoose · Tier 8 · rolls 5–8")).toHaveClass(
      "text-xs",
      "text-muted",
    );
  });

  it("puts Corrupted in red at the bottom", () => {
    const container = show("Rare", "\n--------\nCorrupted");

    const corrupted = screen.getByText("Corrupted");
    expect(corrupted).toHaveClass("text-danger");
    expect(container.querySelector(".tooltip-body")!.lastElementChild).toContainElement(corrupted);
  });

  it("keeps red for Corrupted; other states are grey", () => {
    show("Rare", "\n--------\nFractured Item\nMirrored");

    for (const state of ["Fractured", "Mirrored"]) {
      expect(screen.getByText(state)).toHaveClass("text-muted");
    }
  });

  it("leaves no empty section, and so no stray divider, without a class or properties", () => {
    // As an item from a PoB code has: no item class and no base stats.
    const worn = { ...item("Rare"), itemClass: null, properties: [] };
    const { container } = render(<ItemBreakdown item={worn} />);

    for (const section of container.querySelector(".tooltip-body")!.children) {
      expect(section.textContent).not.toBe("");
    }
  });

  it("draws corner ornaments that screen readers skip", () => {
    const corners = show("Rare").querySelectorAll("svg.corner");

    expect(corners).toHaveLength(4);
    corners.forEach((corner) => expect(corner).toHaveAttribute("aria-hidden", "true"));
  });
});
