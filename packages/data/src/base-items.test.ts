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

describe("hidden weapon damage on a base (the Crone Knife's 25% cold)", () => {
  const mods = {
    DaggerImplicitColdDamage1: {
      stats: [{ id: "local_weapon_implicit_hidden_%_base_damage_is_cold", min: 25, max: 25 }],
    },
    ImplicitAddedLightning1: {
      stats: [
        { id: "local_weapon_implicit_hidden_added_minimum_lightning_damage", min: 2, max: 2 },
        { id: "local_weapon_implicit_hidden_added_maximum_lightning_damage", min: 9, max: 9 },
      ],
    },
    DaggerImplicitLifeOnKill1: { stats: [{ id: "life_gained_on_kill", min: 8, max: 12 }] },
  };

  it("reads the share of base damage that is another type", () => {
    const [item] = trimBaseItems(
      { "Metadata/a": raw({ name: "Crone Knife", implicits: ["DaggerImplicitColdDamage1"] }) },
      mods,
    );
    expect(item?.hiddenDamage).toEqual({ asPercent: { cold: 25 }, added: {} });
  });

  it("reads hidden added damage as a range", () => {
    const [item] = trimBaseItems(
      { "Metadata/a": raw({ name: "Storm Dagger", implicits: ["ImplicitAddedLightning1"] }) },
      mods,
    );
    expect(item?.hiddenDamage).toEqual({
      asPercent: {},
      added: { lightning: { min: 2, max: 9 } },
    });
  });

  it("leaves the field out when there is nothing hidden, or no mod data was given", () => {
    const withLife = raw({ name: "Skinning Knife", implicits: ["DaggerImplicitLifeOnKill1"] });
    expect(trimBaseItems({ "Metadata/a": withLife }, mods)[0]).not.toHaveProperty("hiddenDamage");
    const knife = raw({ name: "Crone Knife", implicits: ["DaggerImplicitColdDamage1"] });
    expect(trimBaseItems({ "Metadata/a": knife })[0]).not.toHaveProperty("hiddenDamage");
  });

  it("is checked by the validator", () => {
    const good: BaseItem = {
      name: "Crone Knife",
      itemClass: "Daggers",
      dropLevel: 1,
      requirements: { level: 1, str: 0, dex: 0, int: 0 },
      implicits: [],
      properties: {},
      hiddenDamage: { asPercent: { cold: 25 }, added: {} },
    };
    expect(validateBaseItems([good])).toHaveLength(1);
    const bad = { ...good, hiddenDamage: { asPercent: { cold: "25" }, added: {} } };
    expect(() => validateBaseItems([bad])).toThrow(/hidden/);
    const badType = { ...good, hiddenDamage: { asPercent: { physical: 5 }, added: {} } };
    expect(() => validateBaseItems([badType])).toThrow(/hidden/);
  });
});

describe("hidden weapon damage the trimmer does not understand", () => {
  const knife = (stats: { id: string; min: number; max: number }[]) =>
    trimBaseItems({ "Metadata/a": raw({ implicits: ["X"] }) }, { X: { stats } });
  const id = (rest: string) => `local_weapon_implicit_hidden_${rest}`;

  it.each([
    ["an unknown type", [{ id: id("%_base_damage_is_physical"), min: 5, max: 5 }]],
    ["an unknown kind", [{ id: id("something_else"), min: 5, max: 5 }]],
    ["differing min and max", [{ id: id("%_base_damage_is_cold"), min: 5, max: 6 }]],
    ["half an added range", [{ id: id("added_minimum_chaos_damage"), min: 1, max: 1 }]],
  ])("throws for %s", (_label, stats) => {
    expect(() => knife(stats)).toThrow(/Hidden weapon stat/);
  });

  it("throws when a type is given twice", () => {
    const stat = { id: id("%_base_damage_is_cold"), min: 5, max: 5 };
    expect(() => knife([stat, stat])).toThrow(/given twice/);
  });

  it("keeps a minimum of 0 in an added range", () => {
    const [item] = knife([
      { id: id("added_minimum_lightning_damage"), min: 0, max: 0 },
      { id: id("added_maximum_lightning_damage"), min: 67, max: 67 },
    ]);
    expect(item?.hiddenDamage?.added).toEqual({ lightning: { min: 0, max: 67 } });
  });

  it("is checked by the validator for a backwards or empty range", () => {
    const base = {
      name: "x",
      itemClass: "Daggers",
      dropLevel: 1,
      requirements: { level: 1, str: 0, dex: 0, int: 0 },
      implicits: [],
      properties: {},
    };
    const backwards = {
      ...base,
      hiddenDamage: { asPercent: {}, added: { cold: { min: 9, max: 2 } } },
    };
    const empty = { ...base, hiddenDamage: { asPercent: {}, added: {} } };
    expect(() => validateBaseItems([backwards])).toThrow(/hidden/);
    expect(() => validateBaseItems([empty])).toThrow(/hidden/);
  });
});
