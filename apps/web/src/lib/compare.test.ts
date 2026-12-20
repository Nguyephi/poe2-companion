import { parseItem, readPobBuild, type ParsedItem } from "@poe2/items";
import { describe, expect, it } from "vitest";
import { fixture, SAMPLE_XML } from "@/test/pob";
import { isSameItem, slotsFor, statDifference } from "./compare";

const helmet = fixture("rare-helmet-pain-veil-ctrl-alt-c");
const carrion = parseItem(fixture("rare-dagger-carrion-stinger-ctrl-alt-c"));
const victory = parseItem(fixture("rare-dagger-victory-impaler-ctrl-alt-c"));
const build = readPobBuild(SAMPLE_XML);
const equipped = (slot: string): ParsedItem => {
  const found = build.equipped.find((entry) => entry.slot === slot);
  if (!found) throw new Error(`Nothing in ${slot}`);
  return found.item;
};

describe("slotsFor: item class to equipped slots", () => {
  it.each([
    ["Helmets", ["Helmet"]],
    ["Body Armours", ["Body Armour"]],
    ["Gloves", ["Gloves"]],
    ["Boots", ["Boots"]],
    ["Amulets", ["Amulet"]],
    ["Belts", ["Belt"]],
    ["Rings", ["Ring 1", "Ring 2"]],
    ["Daggers", ["Weapon 1", "Weapon 2"]],
    ["Claws", ["Weapon 1", "Weapon 2"]],
    ["Wands", ["Weapon 1", "Weapon 2"]],
    ["Sceptres", ["Weapon 1", "Weapon 2"]],
    ["Spears", ["Weapon 1", "Weapon 2"]],
    ["Flails", ["Weapon 1", "Weapon 2"]],
    ["One Hand Maces", ["Weapon 1", "Weapon 2"]],
    ["One Hand Swords", ["Weapon 1", "Weapon 2"]],
    ["One Hand Axes", ["Weapon 1", "Weapon 2"]],
    ["Bows", ["Weapon 1"]],
    ["Crossbows", ["Weapon 1"]],
    ["Staves", ["Weapon 1"]],
    ["Quarterstaves", ["Weapon 1"]],
    ["Two Hand Maces", ["Weapon 1"]],
    ["Two Hand Swords", ["Weapon 1"]],
    ["Two Hand Axes", ["Weapon 1"]],
    ["Shields", ["Weapon 2"]],
    ["Bucklers", ["Weapon 2"]],
    ["Foci", ["Weapon 2"]],
    ["Quivers", ["Weapon 2"]],
    ["Life Flasks", ["Flask 1"]],
    ["Mana Flasks", ["Flask 2"]],
    ["Charms", ["Charm 1", "Charm 2", "Charm 3"]],
  ])("%s", (itemClass, slots) => {
    expect(slotsFor(itemClass)).toEqual(slots);
  });

  it.each(["Stackable Currency", "constructor", "", null])("has none for %j", (itemClass) => {
    expect(slotsFor(itemClass)).toEqual([]);
  });
});

describe("isSameItem: the in-game copy against the PoB item", () => {
  it.each([
    ["Helmet", parseItem(helmet)],
    ["Weapon 1", carrion],
    ["Weapon 2", victory],
  ])("matches %s, though the two texts differ", (slot, copy) => {
    expect(isSameItem(copy, equipped(slot))).toBe(true);
  });

  it.each([
    ["a modifier value", "+17(11-19) to maximum Life", "+18(11-19) to maximum Life"],
    ["the name", "Pain Veil", "Grim Veil"],
    ["the base type", "Guarded Helm", "Rusted Helm"],
  ])("is not fooled when %s differs", (_what, from, to) => {
    expect(isSameItem(parseItem(helmet.replace(from, to)), equipped("Helmet"))).toBe(false);
  });
});

describe("items the text cannot tell apart", () => {
  const flask = (quality: string, level: number) =>
    parseItem(
      `Item Class: Life Flasks\nRarity: Normal\nLesser Life Flask\n--------\n${quality}Item Level: ${level}`,
    );

  it("does not call a white item Equipped when its quality or item level differs", () => {
    const worn = flask("", 2);

    expect(isSameItem(flask("", 2), worn)).toBe(true);
    expect(isSameItem(flask("", 40), worn)).toBe(false);
    expect(isSameItem(flask("Quality: +20% (augmented)\n--------\n", 2), worn)).toBe(false);
  });

  it("never calls an unidentified item Equipped, or lists modifiers it hides", () => {
    const hidden = parseItem(
      "Item Class: Helmets\nRarity: Rare\nGuarded Helm\n--------\nArmour: 62\n--------\nItem Level: 22\n--------\nUnidentified",
    );

    expect(isSameItem(hidden, hidden)).toBe(false);
    expect(statDifference(hidden, equipped("Helmet"))).toEqual({
      gained: [],
      lost: [],
      changed: [{ text: "Armour: 62", deltas: [12] }],
    });
  });
});

describe("statDifference", () => {
  const ringWith = (line: string) =>
    parseItem(
      `Item Class: Rings\nRarity: Rare\nA\nIron Ring\n--------\nItem Level: 3\n--------\n${line}`,
    );

  it("says what a line with two numbers read before", () => {
    const difference = statDifference(
      ringWith("Adds 7 to 20 Fire Damage"),
      ringWith("Adds 7 to 16 Fire Damage"),
    );

    expect(difference.changed).toEqual([
      { text: "Adds 7 to 20 Fire Damage", was: "Adds 7 to 16 Fire Damage", deltas: [0, 4] },
    ]);
  });

  it("reads a hyphen between numbers as a range, not a minus sign", () => {
    const difference = statDifference(ringWith("Adds 1-10 Damage"), ringWith("Adds 1-12 Damage"));

    expect(difference.changed[0]?.deltas).toEqual([0, -2]);
  });

  it("reads a defence written with a thousands separator", () => {
    const armoured = (value: string) => ({
      ...ringWith("+1 to Strength"),
      properties: [{ name: "Armour", value, augmented: false }],
    });

    expect(statDifference(armoured("1,204"), armoured("1,200")).changed).toEqual([
      { text: "Armour: 1,204", deltas: [4] },
    ]);
  });

  it("lists what two real daggers gain and lose, adding up lines that read the same", () => {
    const difference = statDifference(carrion, victory);

    expect(difference.gained).toEqual([
      "Adds 12 to 21 Fire Damage",
      "Adds 7 to 16 Physical Damage",
      "29% increased Elemental Damage with Attacks",
      "+6 to Dexterity",
    ]);
    expect(difference.lost).toEqual([
      "Adds 2 to 23 Lightning Damage",
      "Gain 10 Life per enemy killed",
      "Adds 5 to 6 Cold Damage",
      "23% increased Physical Damage",
      "+30 to Accuracy Rating",
      "8% increased Attack Speed",
      "Causes 31% increased Stun Buildup",
      "Grants 2 Life per Enemy Hit",
    ]);
    expect(difference.changed).toEqual([]);
  });

  it("gives the numeric change of a line both have, and of shared defences", () => {
    const better = parseItem(
      helmet
        .replace("+17(11-19) to maximum Life", "+21(11-19) to maximum Life")
        .replace("1.8(1-2) Life", "1.5(1-2) Life")
        .replace("Armour: 50", "Armour: 62"),
    );

    expect(statDifference(better, equipped("Helmet"))).toEqual({
      gained: [],
      lost: [],
      changed: [
        { text: "Armour: 62", deltas: [12] },
        { text: "+21 to maximum Life", deltas: [4] },
        { text: "1.5 Life Regeneration per second", deltas: [-0.3] },
      ],
    });
  });

  it("leaves out a defence that only one item has", () => {
    const difference = statDifference(parseItem(helmet), carrion);

    expect(difference.changed.map((c) => c.text)).not.toContain("Armour: 50");
  });
});
