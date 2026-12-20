import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LootPage from "@/app/loot/page";
import { FakeSocket, open, sendItem } from "@/test/fake-helper";
import { fixture, storeSampleCharacter } from "@/test/pob";
import { CharacterProvider } from "./character-provider";
import { HelperProvider } from "./helper-provider";

const helmet = fixture("rare-helmet-pain-veil-ctrl-alt-c");
const ring = `Item Class: Rings
Rarity: Rare
New Loop
Iron Ring
--------
Item Level: 30
--------
{ Suffix Modifier "of the Fox" (Tier: 6) — Attribute }
+14(13-16) to Dexterity`;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  FakeSocket.instances = [];
  vi.stubGlobal("WebSocket", FakeSocket);
});
afterEach(() => vi.unstubAllGlobals());

function capture(text: string) {
  render(
    <CharacterProvider>
      <HelperProvider>
        <LootPage />
      </HelperProvider>
    </CharacterProvider>,
  );
  open();
  sendItem(text);
}

const comparison = () => screen.queryByRole("region", { name: "Comparison (estimate)" });
const names = () => screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);

describe("Loot appraisal against equipped gear", () => {
  it("shows only the item when no character is imported", () => {
    capture(helmet);

    expect(names()).toEqual(["Pain Veil"]);
    expect(comparison()).not.toBeInTheDocument();
    expect(screen.queryByText("Equipped")).not.toBeInTheDocument();
  });

  it("shows only the item when its class has no slot", () => {
    storeSampleCharacter();

    capture("Item Class: Stackable Currency\nRarity: Currency\nExalted Orb");

    expect(names()).toEqual(["Exalted Orb"]);
    expect(comparison()).not.toBeInTheDocument();
  });

  it("says Equipped for the item already worn, without comparing", () => {
    storeSampleCharacter();

    capture(helmet);

    expect(screen.getByText("Equipped")).toBeInTheDocument();
    expect(names()).toEqual(["Pain Veil"]);
    expect(comparison()).not.toBeInTheDocument();
  });

  it("shows both rings beside a new one, each with its differences", () => {
    storeSampleCharacter();

    capture(ring);

    expect(names()).toEqual(["New Loop", "Golem Knot", "Corpse Turn"]);
    const section = within(comparison()!);
    for (const name of [
      "Compared with Golem Knot (Ring 1)",
      "Compared with Corpse Turn (Ring 2)",
    ]) {
      const list = within(section.getByRole("group", { name }));
      expect(list.getByText("+14 to Dexterity")).toBeInTheDocument();
    }
    expect(comparison()).toHaveTextContent("no verdict");
    expect(comparison()).not.toHaveTextContent(/null|undefined|NaN/);
    expect(comparison()!.querySelector("[class*=text-danger], [class*=green]")).toBeNull();
  });

  it("marks a change up or down with the number", () => {
    storeSampleCharacter();

    capture(helmet.replace("+17(11-19) to maximum Life", "+21(11-19) to maximum Life"));

    expect(comparison()).toHaveTextContent("▲up +4");
    expect(comparison()).toHaveTextContent("+21 to maximum Life");
  });

  it("says an unidentified item's modifiers are unknown, and lists none as lost", () => {
    storeSampleCharacter();

    capture(
      "Item Class: Rings\nRarity: Rare\nIron Ring\n--------\nItem Level: 30\n--------\nUnidentified",
    );

    expect(comparison()).toHaveTextContent("Unidentified: its modifiers are not known yet.");
    expect(comparison()).not.toHaveTextContent("Lost");
  });

  it("warns that a two-handed weapon also replaces the off hand", () => {
    storeSampleCharacter();

    capture("Item Class: Bows\nRarity: Magic\nAble Bow\n--------\nItem Level: 3");

    expect(comparison()).toHaveTextContent("would also replace Victory Impaler (Weapon 2)");
  });

  it("says when the slot is empty", () => {
    storeSampleCharacter();

    capture("Item Class: Charms\nRarity: Magic\nAble Ruby Charm\n--------\nItem Level: 3");

    expect(comparison()).toHaveTextContent("Nothing equipped in Charm 2, Charm 3");
  });
});
