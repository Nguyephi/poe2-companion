import { parseItem } from "@poe2/items";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { statKey, type Mark } from "@/lib/compare";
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

  describe("read against another item", () => {
    const against = (marks: [string, Mark][]) =>
      render(
        <ItemBreakdown
          item={item("Rare")}
          against={{ marks: new Map(marks.map(([line, mark]) => [statKey(line), mark])) }}
        />,
      );

    it("colours a higher line green and a lower one red, with the gap and a word for screen readers", () => {
      against([
        ["+6 to Strength", { tone: "better", deltas: [4] }],
        ["+10 to Dexterity", { tone: "worse", deltas: [-2] }],
      ]);

      const better = screen.getByText("+6 to Strength").closest("li")!;
      expect(better.firstElementChild).toHaveClass("text-better");
      expect(better).toHaveTextContent("+4");
      expect(better.querySelector(".sr-only")).toHaveTextContent("better");
      const worse = screen.getByText("+10 to Dexterity").closest("li")!;
      expect(worse.firstElementChild).toHaveClass("text-worse");
      expect(worse).toHaveTextContent("-2");
      expect(worse.querySelector(".sr-only")).toHaveTextContent("worse");
    });

    it("grays a different stat, and a gray line with numbers still shows them", () => {
      against([
        ["+6 to Strength", { tone: "neutral", deltas: [] }],
        ["+10 to Dexterity", { tone: "neutral", deltas: [3] }],
      ]);

      const different = screen.getByText("+6 to Strength").closest("li")!;
      expect(different.firstElementChild).toHaveClass("text-muted");
      expect(different).not.toHaveTextContent(/[+-]\d+ ?(better|worse)/);
      expect(different.querySelector(".sr-only")).toHaveTextContent("different");
      expect(screen.getByText("+10 to Dexterity").closest("li")).toHaveTextContent("+3");
    });

    it("colours a base stat such as Armour", () => {
      const worn = {
        ...item("Rare"),
        properties: [{ name: "Armour", value: "50", augmented: false }],
      };
      render(
        <ItemBreakdown
          item={worn}
          against={{ marks: new Map([["Armour", { tone: "worse", deltas: [-12] }]]) }}
        />,
      );

      expect(screen.getByText("50")).toHaveClass("text-worse");
      expect(screen.getByText("50").closest("div")).toHaveTextContent("-12");
    });

    it("shows a glyph as well as the colour, and the change of every number in a range", () => {
      against([["+6 to Strength", { tone: "worse", deltas: [0, -3] }]]);

      const line = screen.getByText("+6 to Strength", { exact: false }).closest("li")!;
      expect(line).toHaveTextContent("▼ 0, -3");
    });

    it("colours every line of one stat, with the change on the first only", () => {
      const twice = parseItem(
        "Item Class: Rings\nRarity: Rare\nA\nIron Ring\n--------\nItem Level: 3\n--------\n+10 to Strength\n+20 to Strength",
      );
      const marks = new Map([
        [statKey("+10 to Strength"), { tone: "worse", deltas: [-5] } as Mark],
      ]);
      render(<ItemBreakdown item={twice} against={{ marks }} />);

      const lines = screen.getAllByText(/to Strength/).map((el) => el.closest("li")!);
      expect(lines).toHaveLength(2);
      for (const line of lines) expect(line.firstElementChild).toHaveClass("text-worse");
      expect(lines[0]).toHaveTextContent("-5");
      expect(lines[1]).not.toHaveTextContent("-5");
    });

    it("marks a rune line too", () => {
      const runed = parseItem(
        "Item Class: Helmets\nRarity: Rare\nA\nGuarded Helm\n--------\nItem Level: 3\n--------\n+10% to Fire Resistance (rune)",
      );
      const marks = new Map([
        [statKey("+10% to Fire Resistance"), { tone: "better", deltas: [5] } as Mark],
      ]);
      render(<ItemBreakdown item={runed} against={{ marks }} />);

      expect(screen.getByText(/to Fire Resistance/).closest("li")).toHaveClass("text-better");
    });

    it("looks the same without a comparison", () => {
      const { container } = render(<ItemBreakdown item={item("Rare")} />);

      expect(container.querySelector(".text-better, .text-worse")).toBeNull();
      expect(screen.queryByText("Only on the new item")).not.toBeInTheDocument();
    });
  });

  it("draws corner ornaments that screen readers skip", () => {
    const corners = show("Rare").querySelectorAll("svg.corner");

    expect(corners).toHaveLength(4);
    corners.forEach((corner) => expect(corner).toHaveAttribute("aria-hidden", "true"));
  });
});
