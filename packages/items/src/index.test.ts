import { describe, expect, it } from "vitest";
import carrion from "../fixtures/rare-dagger-carrion-stinger-ctrl-alt-c.txt?raw";
import victory from "../fixtures/rare-dagger-victory-impaler-ctrl-alt-c.txt?raw";
import painVeil from "../fixtures/rare-helmet-pain-veil-ctrl-alt-c.txt?raw";
import { parseItem, type Mod } from "./index";

/** Compact view of a mod: type, name, tier, and each line with its [value, min, max] rolls. */
const summarise = (mods: Mod[]) =>
  mods.map((mod) => ({
    type: mod.type,
    name: mod.name,
    tier: mod.tier,
    lines: mod.lines.map((line) => [line.text, line.rolls.map((r) => [r.value, r.min, r.max])]),
  }));

describe("parseItem: real Ctrl+Alt+C fixtures", () => {
  it("parses the fractured dagger (Carrion Stinger)", () => {
    const item = parseItem(carrion);

    expect(item).toMatchObject({
      itemClass: "Daggers",
      rarity: "Rare",
      name: "Carrion Stinger",
      baseType: "Crone Knife",
      itemLevel: 8,
      quality: null,
      requirements: { level: 15, str: null, dex: 9, int: 8 },
      sockets: ["S"],
      corrupted: false,
      fractured: true,
      advanced: true,
      implicits: [],
      unparsed: [],
    });
    expect(item.properties).toContainEqual({
      name: "Elemental Damage",
      value: "12-21 (fire), 1-3 (cold)",
      augmented: false,
    });
    expect(item.runes.map((r) => r.text)).toEqual(["Adds 7 to 11 Fire Damage"]);
    expect(summarise(item.explicits)).toEqual([
      {
        type: "prefix",
        name: "Polished",
        tier: 7,
        lines: [
          [
            "Adds 7 to 16 Physical Damage",
            [
              [7, 6, 9],
              [16, 11, 16],
            ],
          ],
        ],
      },
      {
        type: "prefix",
        name: "Catalysing",
        tier: 6,
        lines: [["29% increased Elemental Damage with Attacks", [[29, 19, 35]]]],
      },
      {
        type: "prefix",
        name: "Smouldering",
        tier: 9,
        lines: [
          [
            "Adds 5 to 10 Fire Damage",
            [
              [5, 4, 6],
              [10, 7, 10],
            ],
          ],
        ],
      },
      {
        type: "suffix",
        name: "of the Mongoose",
        tier: 8,
        lines: [["+6 to Dexterity", [[6, 5, 8]]]],
      },
    ]);
    expect(item.explicits[0]).toMatchObject({
      flags: ["fractured"],
      tags: ["Damage", "Physical", "Attack"],
    });
  });

  it("parses the dagger with an implicit and multi-line mods (Victory Impaler)", () => {
    const item = parseItem(victory);

    expect(item).toMatchObject({
      itemClass: "Daggers",
      rarity: "Rare",
      name: "Victory Impaler",
      baseType: "Skinning Knife",
      itemLevel: 20,
      quality: null,
      requirements: { level: 16, str: null, dex: 21, int: 16 },
      sockets: ["S"],
      corrupted: false,
      fractured: false,
      unparsed: [],
    });
    expect(item.runes.map((r) => r.text)).toEqual(["Adds 1 to 10 Lightning Damage"]);
    expect(summarise(item.implicits)).toEqual([
      {
        type: "implicit",
        name: null,
        tier: null,
        lines: [["Gain 10 Life per enemy killed", [[10, 8, 12]]]],
      },
    ]);
    expect(summarise(item.explicits)).toEqual([
      {
        type: "prefix",
        name: "Chilled",
        tier: 9,
        lines: [
          [
            "Adds 5 to 6 Cold Damage",
            [
              [5, 3, 5],
              [6, 6, 9],
            ],
          ],
        ],
      },
      {
        type: "prefix",
        name: "Journeyman's",
        tier: 7,
        lines: [
          ["23% increased Physical Damage", [[23, 20, 24]]],
          ["+30 to Accuracy Rating", [[30, 21, 46]]],
        ],
      },
      {
        type: "prefix",
        name: "Buzzing",
        tier: 9,
        lines: [["Adds 1 to 13 Lightning Damage", [[13, 13, 19]]]],
      },
      {
        type: "suffix",
        name: "of Ease",
        tier: 7,
        lines: [["8% increased Attack Speed", [[8, 8, 10]]]],
      },
      {
        type: "suffix",
        name: "of the Brawler",
        tier: 5,
        lines: [["Causes 31% increased Stun Buildup", [[31, 31, 40]]]],
      },
      {
        type: "suffix",
        name: "of Rejuvenation",
        tier: 4,
        lines: [["Grants 2 Life per Enemy Hit", []]],
      },
    ]);
  });

  it("parses the helmet (Pain Veil)", () => {
    const item = parseItem(painVeil);

    expect(item).toMatchObject({
      itemClass: "Helmets",
      rarity: "Rare",
      name: "Pain Veil",
      baseType: "Guarded Helm",
      itemLevel: 22,
      quality: null,
      requirements: { level: 17, str: 11, dex: 11, int: null },
      sockets: [],
      runes: [],
      implicits: [],
      corrupted: false,
      unparsed: [],
    });
    expect(item.properties).toEqual([
      { name: "Armour", value: "50", augmented: true },
      { name: "Evasion Rating", value: "40", augmented: true },
    ]);
    expect(summarise(item.explicits)).toEqual([
      {
        type: "prefix",
        name: "Thug's",
        tier: 5,
        lines: [
          ["19% increased Armour and Evasion", [[19, 14, 20]]],
          ["+17 to maximum Life", [[17, 11, 19]]],
        ],
      },
      {
        type: "prefix",
        name: "Beryl",
        tier: 10,
        lines: [["+12 to maximum Mana", [[12, 10, 14]]]],
      },
      {
        type: "suffix",
        name: "of Havoc",
        tier: 4,
        lines: [["18% increased Critical Hit Chance", [[18, 15, 19]]]],
      },
      {
        type: "suffix",
        name: "of the Newt",
        tier: 8,
        lines: [["1.8 Life Regeneration per second", [[1.8, 1, 2]]]],
      },
      {
        type: "suffix",
        name: "of the Fox",
        tier: 6,
        lines: [["+14 to Dexterity", [[14, 13, 16]]]],
      },
    ]);
  });

  it("gives the same result with Windows line endings", () => {
    expect(parseItem(carrion.replace(/\n/g, "\r\n"))).toEqual(parseItem(carrion));
  });
});

// SYNTHETIC inputs: written by hand, not copied from the game. They cover cases with no real
// fixture yet, so the formats here are assumptions until real samples confirm them.
describe("parseItem: synthetic inputs", () => {
  const plain = [
    "Item Class: Body Armours",
    "Rarity: Rare",
    "Test Shell",
    "Test Vest",
    "--------",
    "Quality: +20% (augmented)",
    "Armour: 100 (augmented)",
    "--------",
    "Item Level: 30",
    "--------",
    "+5 to Strength (implicit)",
    "--------",
    "+40 to maximum Life",
    "12% increased Armour (fractured)",
    "--------",
    "Some flavour text.",
    "--------",
    "Corrupted",
    "--------",
    "Note: ~price 1 exalted",
  ].join("\n");

  it("reads a plain Ctrl+C copy with quality, implicit and corrupted", () => {
    const item = parseItem(plain);

    expect(item).toMatchObject({ quality: 20, corrupted: true, advanced: false, itemLevel: 30 });
    expect(item.implicits.flatMap((m) => m.lines.map((l) => l.text))).toEqual(["+5 to Strength"]);
    expect(item.explicits.map((m) => [m.type, m.tier, m.flags, m.lines[0]?.text])).toEqual([
      [null, null, [], "+40 to maximum Life"],
      [null, null, ["fractured"], "12% increased Armour"],
    ]);
    expect(item.unparsed).toEqual(["Some flavour text.", "Note: ~price 1 exalted"]);
  });

  it("uses the single name line as the name of a magic item", () => {
    const item = parseItem("Item Class: Rings\nRarity: Magic\nTest Ring of Testing\n--------");

    expect(item).toMatchObject({ name: "Test Ring of Testing", baseType: null, unparsed: [] });
  });

  it("keeps every line of text that is not an item", () => {
    const item = parseItem("hello\n\nworld");

    expect(item).toMatchObject({ itemClass: null, rarity: null, unparsed: ["hello", "world"] });
  });

  it("keeps a second pasted item in unparsed instead of merging it", () => {
    const item = parseItem(`${carrion}\n${painVeil}`);

    expect(item.name).toBe("Carrion Stinger");
    expect(item.explicits).toHaveLength(4);
    expect(item.unparsed).toContain("Pain Veil");
  });

  it("keeps lines under an unrecognised modifier header", () => {
    const item = parseItem("Item Class: Rings\nItem Level: 1\n--------\n{ Mystery }\n+1 to Luck");

    expect(item.unparsed).toEqual(["{ Mystery }", "+1 to Luck"]);
  });
});
