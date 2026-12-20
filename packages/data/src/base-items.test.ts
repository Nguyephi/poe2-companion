import { describe, expect, it } from "vitest";
import {
  GAME_CLASSES,
  toGameClass,
  trimBaseItems,
  validateBaseItems,
  type BaseItem,
} from "./base-items";

describe("toGameClass: the data's class names as the game's item copies write them", () => {
  it.each([
    ["Dagger", "Daggers"],
    ["Helmet", "Helmets"],
    ["Body Armour", "Body Armours"],
    ["Boots", "Boots"],
    ["Ring", "Rings"],
    ["Staff", "Staves"],
    ["Warstaff", "Quarterstaves"],
    ["Focus", "Foci"],
    ["LifeFlask", "Life Flasks"],
    ["ManaFlask", "Mana Flasks"],
    ["UtilityFlask", "Charms"],
    ["Two Hand Sword", "Two Hand Swords"],
  ])("%s is %s", (dataClass, gameClass) => {
    expect(toGameClass(dataClass)).toBe(gameClass);
  });

  it.each(["StackableCurrency", "Active Skill Gem", "constructor", ""])(
    "has none for %j",
    (name) => {
      expect(toGameClass(name)).toBeUndefined();
    },
  );

  it("covers the classes the comparison's slot table uses", () => {
    // Copied from apps/web/src/lib/compare.ts; the web app reads this list directly later.
    for (const itemClass of [
      "Helmets",
      "Body Armours",
      "Gloves",
      "Boots",
      "Amulets",
      "Belts",
      "Rings",
      "Claws",
      "Daggers",
      "Wands",
      "Sceptres",
      "Spears",
      "Flails",
      "One Hand Swords",
      "One Hand Axes",
      "One Hand Maces",
      "Bows",
      "Crossbows",
      "Staves",
      "Quarterstaves",
      "Two Hand Swords",
      "Two Hand Axes",
      "Two Hand Maces",
      "Shields",
      "Bucklers",
      "Foci",
      "Quivers",
      "Life Flasks",
      "Mana Flasks",
      "Charms",
    ]) {
      expect(GAME_CLASSES).toContain(itemClass);
    }
  });
});

const raw = (overrides: Record<string, unknown>) => ({
  domain: "item",
  drop_level: 5,
  implicits: [],
  item_class: "Dagger",
  name: "Skinning Knife",
  properties: {},
  release_state: "released",
  requirements: { dexterity: 21, intelligence: 16, level: 16, strength: 0 },
  tags: ["dagger"],
  ...overrides,
});

describe("trimBaseItems", () => {
  it("keeps equippable bases in the game's class names, sorted by name, with only what we use", () => {
    const trimmed = trimBaseItems({
      "Metadata/b": raw({
        name: "Skinning Knife",
        properties: { attack_time: 588, physical_damage_min: 8, physical_damage_max: 21 },
        implicits: ["DaggerImplicitLifeOnKill1"],
      }),
      "Metadata/a": raw({
        name: "Guarded Helm",
        item_class: "Helmet",
        properties: { armour: { min: 42, max: 42 } },
        requirements: { level: 11, strength: 11, dexterity: 11, intelligence: 0 },
      }),
      "Metadata/c": raw({ name: "Exalted Orb", item_class: "StackableCurrency" }),
    });

    expect(trimmed.map((item) => item.name)).toEqual(["Guarded Helm", "Skinning Knife"]);
    expect(trimmed[1]).toEqual({
      name: "Skinning Knife",
      itemClass: "Daggers",
      dropLevel: 5,
      requirements: { level: 16, str: 0, dex: 21, int: 16 },
      implicits: ["DaggerImplicitLifeOnKill1"],
      properties: { attack_time: 588, physical_damage_min: 8, physical_damage_max: 21 },
    });
  });

  it("prefers the released base to a unique-only one of the same name", () => {
    const trimmed = trimBaseItems({
      "Metadata/x": raw({
        name: "Golden Visage",
        item_class: "Helmet",
        release_state: "unique_only",
        drop_level: 1,
      }),
      "Metadata/y": raw({
        name: "Golden Visage",
        item_class: "Helmet",
        release_state: "released",
        drop_level: 9,
      }),
    });

    expect(trimmed).toHaveLength(1);
    expect(trimmed[0]?.dropLevel).toBe(9);
  });

  it("keeps every variant when released bases of one name differ, and merges identical ones", () => {
    const trimmed = trimBaseItems({
      "Metadata/a": raw({
        name: "Studded Boots",
        item_class: "Boots",
        drop_level: 54,
        properties: { evasion: { min: 186, max: 186 } },
      }),
      "Metadata/b": raw({
        name: "Studded Boots",
        item_class: "Boots",
        drop_level: 28,
        properties: { evasion: { min: 102, max: 102 } },
      }),
      "Metadata/c": raw({
        name: "Studded Boots",
        item_class: "Boots",
        drop_level: 28,
        properties: { evasion: { min: 102, max: 102 } },
      }),
    });

    expect(trimmed.map((item) => item.dropLevel)).toEqual([28, 54]);
  });

  it("leaves out internal [DNT] bases and bases that are unreleased or legacy", () => {
    const trimmed = trimBaseItems({
      "Metadata/a": raw({ name: "[DNT] Aged Axe" }),
      "Metadata/b": raw({ name: "[DNT-UNUSED] Venerable Defender" }),
      "Metadata/c": raw({ name: "Keyblade", release_state: "unreleased" }),
      "Metadata/d": raw({ name: "Old Knife", release_state: "legacy" }),
      "Metadata/e": raw({ name: "Real Knife" }),
    });

    expect(trimmed.map((item) => item.name)).toEqual(["Real Knife"]);
  });

  it("does not take a __proto__ key from the data as a property", () => {
    const [item] = trimBaseItems({
      "Metadata/a": JSON.parse(
        '{"name":"Odd","item_class":"Dagger","release_state":"released","properties":{"__proto__":{"min":1,"max":2},"range":14}}',
      ),
    });

    expect(Object.keys(item?.properties ?? {})).toEqual(["range"]);
  });

  it("reads a missing requirements object as no requirements", () => {
    const [item] = trimBaseItems({ "Metadata/a": raw({ requirements: null }) });

    expect(item?.requirements).toEqual({ level: 0, str: 0, dex: 0, int: 0 });
  });
});

describe("validateBaseItems", () => {
  const good: BaseItem = {
    name: "Skinning Knife",
    itemClass: "Daggers",
    dropLevel: 16,
    requirements: { level: 16, str: 0, dex: 21, int: 16 },
    implicits: [],
    properties: { attack_time: 588, armour: { min: 1, max: 2 } },
  };

  it("accepts two variants of one name when they differ", () => {
    const other = { ...good, dropLevel: 30 };

    expect(validateBaseItems([good, other])).toEqual([good, other]);
  });

  it("accepts a well formed list", () => {
    expect(validateBaseItems([good])).toEqual([good]);
  });

  it.each([
    ["not a list", {}],
    ["a missing name", [{ ...good, name: "" }]],
    ["an unknown class", [{ ...good, itemClass: "Spoons" }]],
    ["a text property value", [{ ...good, properties: { attack_time: "fast" } }]],
    ["a range with a missing end", [{ ...good, properties: { armour: { min: 1 } } }]],
    ["a negative requirement", [{ ...good, requirements: { ...good.requirements, level: -1 } }]],
    ["an exact repeat", [good, good]],
    ["properties that are not an object", [{ ...good, properties: 5 }]],
    ["implicits that are not text", [{ ...good, implicits: [1] }]],
    ["a missing requirement", [{ ...good, requirements: { level: 1, str: 0, dex: 0 } }]],
    ["an entry that is not an object", [good, 7]],
  ])("rejects %s", (_what, data) => {
    expect(() => validateBaseItems(data)).toThrow();
  });
});
