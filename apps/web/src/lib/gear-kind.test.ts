import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GEAR_KINDS, gearKind } from "./gear-kind";

const item = (itemClass: string | null, baseType: string | null = null) => ({
  itemClass,
  baseType,
});

describe("gearKind", () => {
  it("goes by the slot for what is worn", () => {
    expect(gearKind("Helmet")).toBe("helmet");
    expect(gearKind("Ring 2")).toBe("ring");
    expect(gearKind("Ring 3")).toBe("ring");
    expect(gearKind("Charm 1")).toBe("charm");
  });

  it.each([
    ["Crossbows", "crossbow"],
    ["Bows", "bow"],
    ["Quivers", "quiver"],
    ["Bucklers", "shield"],
    ["Foci", "focus"],
    ["Quarterstaves", "staff"],
    ["Wands", "wand"],
    ["Sceptres", "mace"],
    ["Two Hand Maces", "mace"],
    ["Spears", "spear"],
    ["Talismans", "charm"],
    ["Daggers", "blade"],
  ])("draws %s as a %s", (itemClass, kind) => {
    expect(gearKind("Weapon 1", item(itemClass))).toBe(kind);
  });

  it("reads the base type while the class is not known, and falls back to a blade", () => {
    expect(gearKind("Weapon 1", item(null, "Crude Bow"))).toBe("bow");
    expect(gearKind("Weapon 1", item(null, "Recurve Shortbow"))).toBe("bow");
    expect(gearKind("Weapon 1", item(null, "Heavy Greataxe"))).toBe("axe");
    expect(gearKind("Weapon 1", item(null, "Glass Shank"))).toBe("blade");
  });

  it("tells flasks apart by what they are, not only by their slot", () => {
    expect(gearKind("Flask 1", item(null, "Lesser Mana Flask"))).toBe("mana-flask");
    expect(gearKind("Flask 2", item(null, "Lesser Life Flask"))).toBe("life-flask");
    expect(gearKind("Flask 2")).toBe("mana-flask");
  });

  it("has a drawing for a slot it does not know", () => {
    expect(gearKind("Something new")).toBe("other");
  });
});

describe("gear pictures", () => {
  it.each(GEAR_KINDS)("has one for %s", (kind) => {
    expect(existsSync(`public/art/${kind}.webp`)).toBe(true);
  });
});
