import { describe, expect, it } from "vitest";
import { isLocalLine, lineTemplate, trimLocalMods, validateLocalMods, type LocalMod } from "./mods";

const raw = {
  LocalIncreasedPhysicalDamagePercentAndAccuracyRating2: {
    domain: "item",
    generation_type: "prefix",
    groups: ["LocalPhysicalDamagePercent"],
    name: "Journeyman's",
    stats: [
      { id: "local_physical_damage_+%", min: 20, max: 24 },
      { id: "local_accuracy_rating", min: 21, max: 46 },
    ],
    text: "(20-24)% increased [Physical] Damage\n+(21-46) to [Accuracy|Accuracy] Rating",
    spawn_weights: [
      { tag: "weapon", weight: 1 },
      { tag: "default", weight: 0 },
    ],
  },
  LocalIncreasedAttackSpeed2: {
    domain: "item",
    generation_type: "suffix",
    groups: ["LocalIncreasedAttackSpeed"],
    name: "of Ease",
    stats: [{ id: "local_attack_speed_+%", min: 8, max: 10 }],
    text: "(8-10)% increased [Attack] Speed",
    spawn_weights: [{ tag: "weapon", weight: 1 }],
  },
  // A global mod: no local stat, so it is dropped.
  IncreasedLife1: {
    domain: "item",
    generation_type: "prefix",
    groups: ["IncreasedLife"],
    name: "Healthy",
    stats: [{ id: "base_maximum_life", min: 10, max: 19 }],
    text: "+(10-19) to maximum Life",
    spawn_weights: [{ tag: "default", weight: 1 }],
  },
  // A unique's own mod has no spawn tags, so it cannot be tied to a class: dropped.
  UniqueLocalCrit: {
    domain: "item",
    generation_type: "unique",
    groups: [],
    name: "",
    stats: [{ id: "local_critical_strike_chance", min: 300, max: 500 }],
    text: "+(3-5)% to [Critical|Critical Hit] Chance",
    spawn_weights: [],
  },
  // Hybrid: a local Accuracy line with a global Light Radius line. Only Accuracy is kept.
  LocalLightRadiusAndAccuracy1: {
    domain: "item",
    generation_type: "suffix",
    groups: [],
    name: "of Shining",
    stats: [
      { id: "light_radius_+%", min: 5, max: 10 },
      { id: "local_accuracy_rating", min: 10, max: 20 },
    ],
    text: "(5-10)% increased Light Radius\n+(10-20) to [Accuracy|Accuracy] Rating",
    spawn_weights: [{ tag: "weapon", weight: 1 }],
  },
  // Two-hand swords only: the one-hand weight comes first and excludes one-hand swords.
  LocalAddedFireDamageTwoHand1: {
    domain: "item",
    generation_type: "prefix",
    groups: [],
    name: "Flaming",
    stats: [{ id: "local_minimum_added_fire_damage", min: 1, max: 2 }],
    text: "Adds (1-2) to (3-4) [Fire] Damage",
    spawn_weights: [
      { tag: "one_hand_weapon", weight: 0 },
      { tag: "sword", weight: 1 },
    ],
  },
  // Rolls on wands only.
  LocalWandOnly: {
    domain: "item",
    generation_type: "prefix",
    groups: [],
    name: "Wandy",
    stats: [{ id: "local_wand_thing", min: 1, max: 2 }],
    text: "Wand thing",
    spawn_weights: [{ tag: "wand", weight: 1 }],
  },
  // A flask mod with a local stat is not gear we compare.
  FlaskLocal: {
    domain: "flask",
    generation_type: "prefix",
    groups: [],
    name: "x",
    stats: [{ id: "local_flask_x", min: 1, max: 2 }],
    text: "x",
    spawn_weights: [{ tag: "default", weight: 1 }],
  },
};

describe("lineTemplate", () => {
  it("reads a negative range", () => {
    expect(lineTemplate("(-10--5)% to Resistance")).toBe("#% to Resistance");
  });

  it("turns a mod's text and an item's line into the same template", () => {
    expect(lineTemplate("(20-24)% increased [Physical] Damage")).toBe(
      "#% increased Physical Damage",
    );
    expect(lineTemplate("23% increased Physical Damage")).toBe("#% increased Physical Damage");
    expect(lineTemplate("+(21-46) to [Accuracy|Accuracy] Rating")).toBe("+# to Accuracy Rating");
    expect(lineTemplate("+30 to Accuracy Rating")).toBe("+# to Accuracy Rating");
  });

  it("keeps the label of a [Tag|Label] marker and the word of a plain [Tag]", () => {
    expect(lineTemplate("(5-9)% increased [Critical|Critical Hit] Chance")).toBe(
      "#% increased Critical Hit Chance",
    );
  });

  it("treats a decimal and a negative value as one number", () => {
    expect(lineTemplate("+1.5 to Level")).toBe("+# to Level");
    expect(lineTemplate("-3% to Resistance")).toBe("-#% to Resistance");
  });

  it("turns an item's 'Adds 5 to 6 Cold Damage' and a mod's range version into one template", () => {
    expect(lineTemplate("Adds (3-5) to (6-9) [Cold] Damage")).toBe("Adds # to # Cold Damage");
    expect(lineTemplate("Adds 5 to 6 Cold Damage")).toBe("Adds # to # Cold Damage");
  });
});

describe("trimLocalMods on malformed entries", () => {
  it("skips what it cannot read instead of throwing", () => {
    expect(
      trimLocalMods({
        a: 5,
        b: { domain: "item", generation_type: "prefix", text: "x", stats: "no" },
        c: {
          domain: "item",
          generation_type: "prefix",
          text: "x",
          stats: [{ id: "local_x", min: 1, max: 2 }],
          spawn_weights: [{ tag: "weapon", weight: "1" }],
        },
      }),
    ).toEqual([]);
  });
});

describe("trimLocalMods", () => {
  const mods = trimLocalMods(raw);

  it("keeps rollable gear mods that have a local stat, one entry per text line", () => {
    expect(mods.map((mod) => mod.id)).toEqual([
      "LocalAddedFireDamageTwoHand1",
      "LocalIncreasedAttackSpeed2",
      "LocalIncreasedPhysicalDamagePercentAndAccuracyRating2",
      "LocalLightRadiusAndAccuracy1",
      "LocalWandOnly",
    ]);
  });

  it("keeps a hybrid mod's local line and drops its global line", () => {
    expect(mods.find((mod) => mod.id === "LocalLightRadiusAndAccuracy1")?.lines).toEqual([
      "+# to Accuracy Rating",
    ]);
  });

  it("keeps the stat ids and ranges, the templates and the spawn tags", () => {
    const journeyman = mods.find((mod) => mod.name === "Journeyman's");
    expect(journeyman).toEqual({
      id: "LocalIncreasedPhysicalDamagePercentAndAccuracyRating2",
      name: "Journeyman's",
      type: "prefix",
      stats: [
        { id: "local_physical_damage_+%", min: 20, max: 24 },
        { id: "local_accuracy_rating", min: 21, max: 46 },
      ],
      lines: ["#% increased Physical Damage", "+# to Accuracy Rating"],
      spawnWeights: [
        { tag: "weapon", weight: 1 },
        { tag: "default", weight: 0 },
      ],
    });
  });

  it("is the same whatever order the source lists mods in", () => {
    const reversed = Object.fromEntries(Object.entries(raw).reverse());
    expect(trimLocalMods(reversed)).toEqual(mods);
  });

  it("passes its own validation", () => {
    expect(() => validateLocalMods(mods)).not.toThrow();
  });
});

describe("validateLocalMods", () => {
  const good: LocalMod = {
    id: "A",
    name: "n",
    type: "prefix",
    stats: [{ id: "local_x", min: 1, max: 2 }],
    lines: ["#"],
    spawnWeights: [{ tag: "weapon", weight: 1 }],
  };

  it("accepts a well formed list", () => {
    expect(validateLocalMods([good])).toEqual([good]);
  });

  it.each([
    ["not a list", {}],
    ["no id", [{ ...good, id: "" }]],
    ["an unknown type", [{ ...good, type: "unique" }]],
    ["no local stat", [{ ...good, stats: [{ id: "base_x", min: 1, max: 2 }] }]],
    ["a bad range", [{ ...good, stats: [{ id: "local_x", min: "1", max: 2 }] }]],
    ["no rollable spawn weight", [{ ...good, spawnWeights: [{ tag: "weapon", weight: 0 }] }]],
    ["a repeated id", [good, good]],
  ])("throws for %s", (_label, data) => {
    expect(() => validateLocalMods(data)).toThrow(/Invalid mods/);
  });
});

describe("isLocalLine", () => {
  const mods = trimLocalMods(raw);

  it("is true for a local line on a class the mod rolls on", () => {
    expect(isLocalLine(mods, "23% increased Physical Damage", "Daggers")).toBe(true);
    expect(isLocalLine(mods, "8% increased Attack Speed", "Daggers")).toBe(true);
  });

  it("is false for a line no local mod writes", () => {
    expect(isLocalLine(mods, "+10 to maximum Life", "Daggers")).toBe(false);
  });

  it("is false for the global line of a hybrid mod", () => {
    expect(isLocalLine(mods, "7% increased Light Radius", "Daggers")).toBe(false);
  });

  it("does not give martial weapon mods to wands", () => {
    expect(isLocalLine(mods, "+30 to Accuracy Rating", "Wands")).toBe(false);
    expect(isLocalLine(mods, "Wand thing", "Wands")).toBe(true);
    expect(isLocalLine(mods, "Wand thing", "Daggers")).toBe(false);
  });

  it("lets a zero weight exclude a class before a later tag allows it", () => {
    expect(isLocalLine(mods, "Adds 2 to 3 Fire Damage", "One Hand Swords")).toBe(false);
    expect(isLocalLine(mods, "Adds 2 to 3 Fire Damage", "Two Hand Swords")).toBe(true);
  });

  it("is false on a class we have no spawn tags for, or none given", () => {
    expect(isLocalLine(mods, "23% increased Physical Damage", "Rings")).toBe(false);
    expect(isLocalLine(mods, "23% increased Physical Damage", null)).toBe(false);
  });
});
