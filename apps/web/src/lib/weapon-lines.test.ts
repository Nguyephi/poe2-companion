import { readPobBuild, type ParsedItem } from "@poe2/items";
import { describe, expect, it } from "vitest";
import { SAMPLE_XML } from "@/test/pob";
import { weaponLines } from "./weapon-lines";

const equipped = new Map(
  readPobBuild(SAMPLE_XML).equipped.map((entry) => [entry.slot, entry.item]),
);
const worn = (slot: string): ParsedItem => {
  const item = equipped.get(slot);
  if (!item) throw new Error(`The sample has nothing in ${slot}`);
  return item;
};
const values = (item: ParsedItem) =>
  Object.fromEntries(weaponLines(item).properties.map((p) => [p.name, p.value]));

describe("weaponLines", () => {
  it("gives the PoB Victory Impaler the numbers its in-game copy shows", () => {
    expect(weaponLines(worn("Weapon 2")).itemClass).toBe("Daggers");
    expect(values(worn("Weapon 2"))).toEqual({
      "Physical Damage": "10-26",
      "Elemental Damage": "5-6 (cold), 2-23 (lightning)",
      "Critical Hit Chance": "14.00%",
      "Attacks per Second": "1.84",
    });
  });

  it("gives the PoB Carrion Stinger the numbers its in-game copy shows", () => {
    expect(values(worn("Weapon 1"))).toEqual({
      "Physical Damage": "11-25",
      "Elemental Damage": "12-21 (fire), 1-3 (cold)",
      "Critical Hit Chance": "17.00%",
      "Attacks per Second": "1.80",
    });
  });

  it("marks them as not coming from the game's own text", () => {
    expect(weaponLines(worn("Weapon 2")).properties.every((p) => !p.augmented)).toBe(true);
  });

  it("names the class of an armour piece from its base, and adds no weapon lines", () => {
    const result = weaponLines(worn("Helmet"));
    expect(result.itemClass).toBe("Helmets");
    expect(result.properties).toEqual([]);
  });

  it("shows nothing for a unique weapon", () => {
    expect(weaponLines({ ...worn("Weapon 2"), rarity: "Unique" }).properties).toEqual([]);
  });

  it("shows nothing for an unidentified weapon", () => {
    expect(weaponLines({ ...worn("Weapon 2"), unidentified: true }).properties).toEqual([]);
  });

  it("shows nothing for a base it does not know, with no class either", () => {
    expect(weaponLines({ ...worn("Weapon 2"), baseType: "Nonexistent Blade" })).toEqual({
      itemClass: null,
      properties: [],
    });
  });

  it("shows nothing when the base has several different variants", () => {
    const result = weaponLines({ ...worn("Weapon 2"), baseType: "Runemastered Torment Club" });
    expect(result.properties).toEqual([]);
  });

  it("shows nothing when a converted base has increased physical damage (order unconfirmed)", () => {
    const stinger = worn("Weapon 1");
    const physical = {
      type: "prefix" as const,
      name: null,
      tier: null,
      tags: [],
      flags: [],
      lines: [{ text: "40% increased Physical Damage", rolls: [] }],
    };
    const result = weaponLines({ ...stinger, explicits: [...stinger.explicits, physical] });
    expect(result.properties).toEqual([]);
  });
});
