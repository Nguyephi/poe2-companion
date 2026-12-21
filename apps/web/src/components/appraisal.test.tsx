import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LootPage from "@/app/loot/page";
import { FakeSocket, open, sendItem } from "@/test/fake-helper";
import { POST } from "@/app/api/weapon-stats/route";
import { forgetWeaponLines } from "@/lib/use-weapon-lines";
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
  forgetWeaponLines();
  localStorage.clear();
  sessionStorage.clear();
  FakeSocket.instances = [];
  vi.stubGlobal("WebSocket", FakeSocket);
});
afterEach(() => vi.unstubAllGlobals());

/** The weapon-lines route, called in place of the network. */
const stubRoute = () =>
  vi.stubGlobal("fetch", (url: string, init: RequestInit) =>
    POST(new Request(`http://localhost${url}`, init)),
  );
const dagger = fixture("rare-dagger-victory-impaler-ctrl-alt-c");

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

const compareButton = () =>
  screen.queryByRole("button", { name: /Compare with equipped|Hide comparison/ });
const compare = () =>
  fireEvent.click(screen.getByRole("button", { name: "Compare with equipped" }));
const panel = (slot: string) => screen.getByText(`Equipped: ${slot}`).parentElement!;
const names = () => screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);

describe("Loot appraisal against equipped gear", () => {
  it("shows only the item when no character is imported", () => {
    capture(helmet);

    expect(names()).toEqual(["Pain Veil"]);
    expect(compareButton()).not.toBeInTheDocument();
    expect(screen.queryByText("Equipped")).not.toBeInTheDocument();
  });

  it("shows only the item when its class has no slot", () => {
    storeSampleCharacter();

    capture("Item Class: Stackable Currency\nRarity: Currency\nExalted Orb");

    expect(names()).toEqual(["Exalted Orb"]);
    expect(compareButton()).not.toBeInTheDocument();
  });

  it("says Equipped for the item already worn, with no button", () => {
    storeSampleCharacter();

    capture(helmet);

    expect(screen.getByText("Equipped")).toBeInTheDocument();
    expect(names()).toEqual(["Pain Veil"]);
    expect(compareButton()).not.toBeInTheDocument();
  });

  it("shows the equipped items beside the new one only after Compare is pressed", () => {
    storeSampleCharacter();
    capture(ring);
    expect(names()).toEqual(["New Loop"]);

    compare();

    expect(names()).toEqual(["New Loop", "Golem Knot", "Corpse Turn"]);
    expect(screen.getByText("New item")).toBeInTheDocument();
    expect(screen.getByText("Equipped: Ring 1")).toBeInTheDocument();
    expect(screen.getByText("Equipped: Ring 2")).toBeInTheDocument();
    const hide = screen.getByRole("button", { name: "Hide comparison" });
    expect(hide).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(hide);
    expect(names()).toEqual(["New Loop"]);
  });

  it("grays a stat only one item has", () => {
    storeSampleCharacter();
    capture(ring);

    compare();

    const worn = within(panel("Ring 1"));
    expect(worn.getAllByText("+6% to Cold Resistance")[0]!).toHaveClass("text-muted");
    expect(panel("Ring 1").querySelector(".text-better, .text-worse")).toBeNull();
  });

  it("colours a shared stat red on the equipped item when it is lower, with the difference", () => {
    storeSampleCharacter();
    capture(helmet.replace("+17(11-19) to maximum Life", "+21(11-19) to maximum Life"));

    compare();

    const line = within(panel("Helmet")).getByText("+17 to maximum Life", { exact: false });
    expect(line).toHaveClass("text-worse");
    expect(line).toHaveTextContent("▼ -4");
    expect(panel("Helmet")).not.toHaveTextContent(/null|undefined|NaN/);
  });

  it("reads the new item's lines from its own side when there is one equipped item", () => {
    storeSampleCharacter();
    capture(helmet.replace("+17(11-19) to maximum Life", "+21(11-19) to maximum Life"));

    compare();

    const line = within(screen.getByText("New item").parentElement!).getByText(
      "+21 to maximum Life",
      { exact: false },
    );
    expect(line).toHaveClass("text-better");
    expect(line).toHaveTextContent("▲ +4");
  });

  it("colours a shared stat green on the equipped item when it is higher", () => {
    storeSampleCharacter();
    capture(helmet.replace("+17(11-19) to maximum Life", "+13(11-19) to maximum Life"));

    compare();

    const line = within(panel("Helmet")).getByText("+17 to maximum Life", { exact: false });
    expect(line).toHaveClass("text-better");
    expect(line).toHaveTextContent("▲ +4");
  });

  it("says what the colours mean and what the estimate leaves out", () => {
    storeSampleCharacter();

    capture(ring);

    expect(screen.getByText(/green means that\s+stat is better/)).toBeInTheDocument();
    expect(screen.getByText(/weapon lines come from the game's base data/)).toBeInTheDocument();
  });

  it("says an unidentified item's modifiers are not known yet", () => {
    storeSampleCharacter();

    capture(
      "Item Class: Rings\nRarity: Rare\nIron Ring\n--------\nItem Level: 30\n--------\nUnidentified",
    );

    expect(screen.getByText("Unidentified: its modifiers are not known yet.")).toBeInTheDocument();
  });

  it("warns that a two-handed weapon also replaces the off hand", () => {
    storeSampleCharacter();

    capture("Item Class: Bows\nRarity: Magic\nAble Bow\n--------\nItem Level: 3");

    expect(screen.getByText(/would also replace Victory Impaler \(Weapon 2\)/)).toBeInTheDocument();
  });

  it("says which slots are empty, and compares with the one that is filled", () => {
    storeSampleCharacter();

    capture("Item Class: Charms\nRarity: Magic\nAble Ruby Charm\n--------\nItem Level: 3");

    expect(screen.getByText("Nothing equipped in Charm 2, Charm 3.")).toBeInTheDocument();
    compare();
    expect(screen.getByText("Equipped: Charm 1")).toBeInTheDocument();
    expect(screen.queryByText("Equipped: Charm 2")).not.toBeInTheDocument();
  });

  describe("weapon lines on equipped weapons", () => {
    const slower = dagger.replace("Attacks per Second: 1.84", "Attacks per Second: 1.50");

    it("fills in the numbers a PoB code lacks, read against the new weapon", async () => {
      stubRoute();
      storeSampleCharacter();
      capture(
        slower.replace(
          "23(20-24)% increased Physical Damage",
          "24(20-24)% increased Physical Damage",
        ),
      );

      compare();

      const victory = within(panel("Weapon 2"));
      expect(await victory.findByText("Attacks per Second:")).toBeInTheDocument();
      expect(victory.getByText("Physical Damage:")).toBeInTheDocument();
      const speed = victory.getByText("1.84");
      expect(speed).toHaveClass("text-better");
      expect(speed.parentElement).toHaveTextContent("▲ +0.34");
      expect(within(panel("Weapon 1")).getByText("1.80")).toBeInTheDocument();
    });

    it("shows the equipped weapons without the lines when the route fails", async () => {
      vi.stubGlobal("fetch", () => Promise.reject(new Error("offline")));
      storeSampleCharacter();
      capture(
        slower.replace(
          "23(20-24)% increased Physical Damage",
          "24(20-24)% increased Physical Damage",
        ),
      );

      compare();

      expect(await screen.findByText("Equipped: Weapon 2")).toBeInTheDocument();
      expect(within(panel("Weapon 2")).queryByText("Attacks per Second:")).not.toBeInTheDocument();
    });

    it("keeps the equipped weapons and drops the lines for a reply that is not what was asked", async () => {
      vi.stubGlobal("fetch", () => Promise.resolve(Response.json({ properties: "nope" })));
      storeSampleCharacter();
      capture(
        slower.replace(
          "23(20-24)% increased Physical Damage",
          "21(20-24)% increased Physical Damage",
        ),
      );

      compare();

      expect(await screen.findByText("Equipped: Weapon 2")).toBeInTheDocument();
      expect(within(panel("Weapon 2")).queryByText("Attacks per Second:")).not.toBeInTheDocument();
    });

    it("tries again after a failed answer, and asks once for a known one", async () => {
      const fetcher = vi
        .fn()
        .mockRejectedValueOnce(new Error("offline"))
        .mockImplementation((url: string, init: RequestInit) =>
          POST(new Request(`http://localhost${url}`, init)),
        );
      vi.stubGlobal("fetch", fetcher);
      storeSampleCharacter();
      capture(
        slower.replace(
          "23(20-24)% increased Physical Damage",
          "20(20-24)% increased Physical Damage",
        ),
      );
      await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));

      compare();
      // Both equipped weapons were asked about once: the first answer failed, the second is kept.
      expect(await within(panel("Weapon 2")).findByText("Attacks per Second:")).toBeInTheDocument();
    });

    it("does not call the route for an item that is not a weapon", () => {
      const fetcher = vi.fn();
      vi.stubGlobal("fetch", fetcher);
      storeSampleCharacter();
      capture(ring);

      compare();

      expect(fetcher).not.toHaveBeenCalled();
    });
  });
});
