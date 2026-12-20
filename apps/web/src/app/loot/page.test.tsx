import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HelperProvider } from "@/components/helper-provider";
import { FakeSocket, open, sendItem } from "@/test/fake-helper";
import LootPage from "./page";

const item = `Item Class: Daggers
Rarity: Rare
Carrion Stinger
Crone Knife
--------
Item Level: 8
--------
{ Suffix Modifier "of the Mongoose" (Tier: 8) — Attribute }
+6(5-8) to Dexterity
--------
Mystery line`;

beforeEach(() => {
  sessionStorage.clear();
  FakeSocket.instances = [];
  vi.stubGlobal("WebSocket", FakeSocket);
});

afterEach(() => vi.unstubAllGlobals());

describe("Loot identifier", () => {
  it("has no paste box or connect checkbox", () => {
    render(<LootPage />, { wrapper: HelperProvider });

    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("checkbox", { name: /connect to the desktop helper/i }),
    ).not.toBeInTheDocument();
  });

  it("says how to capture an item before the first one arrives", () => {
    render(<LootPage />, { wrapper: HelperProvider });

    expect(screen.queryByRole("heading", { level: 2 })).not.toBeInTheDocument();
    expect(screen.getByText(/Ctrl\+D by default/)).toBeInTheDocument();
  });

  it("shows a breakdown of a captured item, including lines it could not read", () => {
    render(<LootPage />, { wrapper: HelperProvider });
    open();

    sendItem(item);

    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Carrion Stinger");
    expect(screen.getByText("Crone Knife")).toBeInTheDocument();
    expect(screen.getByText("+6 to Dexterity")).toBeInTheDocument();
    expect(screen.getByText("Suffix · of the Mongoose · Tier 8 · rolls 5–8")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Unparsed lines" })).toHaveTextContent(
      "Mystery line",
    );
    // The raw text is not shown.
    expect(screen.queryByText(/Item Class: Daggers/)).not.toBeInTheDocument();
  });
});

describe("Loot identifier rarity colours", () => {
  it.each(["Normal", "Magic", "Rare", "Unique"])(
    "colours a %s item's name in the breakdown and the Recent items list",
    (rarity) => {
      render(<LootPage />, { wrapper: HelperProvider });
      open();

      sendItem(`Item Class: Rings\nRarity: ${rarity}\nTest Loop\nIron Ring`);

      const colour = `text-rarity-${rarity.toLowerCase()}`;
      expect(screen.getByRole("heading", { level: 2 })).toHaveClass(colour);
      expect(screen.getByRole("button", { name: /Test Loop|Iron Ring/ })).toHaveClass(
        "slot",
        colour,
      );
    },
  );

  it("lets a slot grow so that a long item name is not clipped", () => {
    render(<LootPage />, { wrapper: HelperProvider });
    open();

    sendItem("Item Class: Rings\nRarity: Magic\nGlinting Iron Ring of the Mongoose");

    const slot = screen.getByRole("button", { name: /Glinting/ });
    expect(slot).toHaveClass("min-h-20");
    expect(slot).not.toHaveClass("h-20", "overflow-hidden");
  });

  it("leaves other rarities in the normal text colour", () => {
    render(<LootPage />, { wrapper: HelperProvider });
    open();

    sendItem("Item Class: Stackable Currency\nRarity: Currency\nExalted Orb");

    expect(screen.getByRole("heading", { level: 2 }).className).not.toContain("text-rarity-");
  });
});
