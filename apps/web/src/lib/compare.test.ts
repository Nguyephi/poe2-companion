import { parseItem, readPobBuild, type ParsedItem } from "@poe2/items";
import { describe, expect, it } from "vitest";
import { fixture, SAMPLE_XML } from "@/test/pob";
import { annotate, fitsSlot, isSameItem, slotsFor, statKey } from "./compare";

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
    ["Talismans", ["Weapon 1"]],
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

  it("never calls an unidentified item Equipped", () => {
    const hidden = parseItem(
      "Item Class: Helmets\nRarity: Rare\nGuarded Helm\n--------\nArmour: 62\n--------\nItem Level: 22\n--------\nUnidentified",
    );

    expect(isSameItem(hidden, hidden)).toBe(false);
  });
});

describe("annotate: one item's lines against the other's, from its own side", () => {
  const ringWith = (...lines: string[]) =>
    parseItem(
      `Item Class: Rings\nRarity: Rare\nA\nIron Ring\n--------\nItem Level: 3\n--------\n${lines.join("\n")}`,
    );
  /** The mark on the line "own" of a ring, read against a ring with the line "other". */
  const mark = (own: string, other: string) =>
    annotate(ringWith(own), ringWith(other)).marks.get(statKey(own));

  it("is green with the difference when this item's stat is higher, red when lower", () => {
    expect(mark("+4% increased Attack Speed", "+2% increased Attack Speed")).toEqual({
      tone: "better",
      deltas: [2],
    });
    expect(mark("+16 to Strength", "+20 to Strength")).toEqual({ tone: "worse", deltas: [-4] });
  });

  it("reads the same two items the opposite way from the other card", () => {
    const a = ringWith("+4% increased Attack Speed");
    const b = ringWith("+2% increased Attack Speed");
    const key = statKey("+4% increased Attack Speed");

    expect(annotate(a, b).marks.get(key)).toEqual({ tone: "better", deltas: [2] });
    expect(annotate(b, a).marks.get(key)).toEqual({ tone: "worse", deltas: [-2] });
  });

  it("grays two different stats on both cards: chaos damage against fire damage", () => {
    const a = ringWith("+4% increased Attack Speed", "Adds 2 Chaos Damage");
    const b = ringWith("+2% increased Attack Speed", "Adds 2 Fire Damage");

    expect(annotate(a, b).marks.get(statKey("Adds 2 Chaos Damage"))).toEqual({
      tone: "neutral",
      deltas: [],
    });
    expect(annotate(b, a).marks.get(statKey("Adds 2 Fire Damage"))).toEqual({
      tone: "neutral",
      deltas: [],
    });
    expect(annotate(a, b).marks.has(statKey("Adds 2 Fire Damage"))).toBe(false);
  });

  it("gives no mark when the values are the same", () => {
    expect(mark("+16 to Strength", "+16 to Strength")).toBeUndefined();
  });

  it("reads a resistance going from negative to positive as higher", () => {
    expect(mark("+20% to Fire Resistance", "-10% to Fire Resistance")).toEqual({
      tone: "better",
      deltas: [30],
    });
  });

  it("reverses green and red for a stat that is worse when higher", () => {
    expect(mark("20% increased Mana Cost of Skills", "10% increased Mana Cost of Skills")).toEqual({
      tone: "worse",
      deltas: [10],
    });
    expect(mark("5% increased Damage taken", "10% increased Damage taken")).toEqual({
      tone: "better",
      deltas: [-5],
    });
    expect(mark("10% reduced Mana Cost of Skills", "5% reduced Mana Cost of Skills")).toEqual({
      tone: "better",
      deltas: [5],
    });
  });

  it("does not read a line about enemies as being about you", () => {
    expect(
      mark("Enemies have 5% increased Damage taken", "Enemies have 10% increased Damage taken")
        ?.tone,
    ).toBe("worse");
  });

  it("does not guess for a 'reduced' line it does not know: gray with the number", () => {
    expect(mark("10% reduced Maximum Life", "5% reduced Maximum Life")).toEqual({
      tone: "neutral",
      deltas: [5],
    });
  });

  it("colours a two-number line only when both numbers move the same way", () => {
    expect(mark("Adds 8 to 20 Fire Damage", "Adds 7 to 16 Fire Damage")).toEqual({
      tone: "better",
      deltas: [1, 4],
    });
    expect(mark("Adds 7 to 20 Fire Damage", "Adds 9 to 16 Fire Damage")).toEqual({
      tone: "neutral",
      deltas: [-2, 4],
    });
  });

  it("reads a hyphen between numbers as a range, not a minus sign", () => {
    expect(mark("Adds 1-10 Damage", "Adds 1-12 Damage")).toEqual({
      tone: "worse",
      deltas: [0, -2],
    });
  });

  it("is one stat when lines are worded the same: the total is read, under one key", () => {
    const { marks } = annotate(
      ringWith("+10 to Strength", "+10 to Strength"),
      ringWith("+15 to Strength"),
    );

    expect([...marks.keys()]).toEqual([statKey("+10 to Strength")]);
    expect(marks.get(statKey("+10 to Strength"))).toEqual({ tone: "better", deltas: [5] });
  });

  it("marks shared defences, with a thousands separator, and skips one only one item has", () => {
    const armoured = (value: string) => ({
      ...ringWith("+1 to Strength"),
      properties: [{ name: "Armour", value, augmented: false }],
    });

    expect(annotate(armoured("1,204"), armoured("1,200")).marks.get("Armour")).toEqual({
      tone: "better",
      deltas: [4],
    });
    expect(annotate(armoured("50"), ringWith("+1 to Strength")).marks.has("Armour")).toBe(false);
  });

  it("marks the PoB helmet against a better copy: red on it, green on the copy", () => {
    const appraised = parseItem(
      helmet
        .replace("+17(11-19) to maximum Life", "+21(11-19) to maximum Life")
        .replace("Armour: 50", "Armour: 62"),
    );
    const worn = annotate(equipped("Helmet"), appraised).marks;
    const copy = annotate(appraised, equipped("Helmet")).marks;

    expect(worn.get("Armour")).toEqual({ tone: "worse", deltas: [-12] });
    expect(worn.get(statKey("+17 to maximum Life"))).toEqual({ tone: "worse", deltas: [-4] });
    expect(copy.get("Armour")).toEqual({ tone: "better", deltas: [12] });
    expect(copy.get(statKey("+21 to maximum Life"))).toEqual({ tone: "better", deltas: [4] });
  });

  it("grays what only the worn dagger has", () => {
    const { marks } = annotate(equipped("Weapon 2"), carrion);

    expect(marks.get(statKey("+30 to Accuracy Rating"))).toEqual({ tone: "neutral", deltas: [] });
  });

  it("gives no modifier marks against, or for, an unidentified item, even one with an implicit", () => {
    const hidden = parseItem(
      "Item Class: Helmets\nRarity: Rare\nGuarded Helm\n--------\nArmour: 62\n--------\nItem Level: 22\n--------\n{ Implicit Modifier }\n+10 to maximum Life (implicit)\n--------\nUnidentified",
    );

    expect([...annotate(equipped("Helmet"), hidden).marks.keys()]).toEqual(["Armour"]);
    expect([...annotate(hidden, equipped("Helmet")).marks.keys()]).toEqual(["Armour"]);
  });
});

describe("fitsSlot: an equipped item's class against the item being compared", () => {
  it("does not compare a wand with a focus in the second weapon slot", () => {
    expect(fitsSlot("Wands", "Weapon 2", "Foci")).toBe(false);
    expect(fitsSlot("Foci", "Weapon 2", "Wands")).toBe(false);
  });

  it("compares a one-handed weapon with another one-handed weapon in either slot", () => {
    expect(fitsSlot("Daggers", "Weapon 1", "Wands")).toBe(true);
    expect(fitsSlot("Daggers", "Weapon 2", "Claws")).toBe(true);
  });

  it("compares a two-handed weapon with whatever is in Weapon 1, and a focus with a shield", () => {
    expect(fitsSlot("Bows", "Weapon 1", "Daggers")).toBe(true);
    expect(fitsSlot("Foci", "Weapon 2", "Shields")).toBe(true);
  });

  it("does not hide anything when the equipped class is unknown, or outside the weapon slots", () => {
    expect(fitsSlot("Daggers", "Weapon 2", null)).toBe(true);
    expect(fitsSlot("Daggers", "Weapon 2", "Not A Class")).toBe(true);
    expect(fitsSlot("Rings", "Ring 1", "Rings")).toBe(true);
    expect(fitsSlot("Helmets", "Helmet", "Helmets")).toBe(true);
  });
});

describe("annotate: weapon lines", () => {
  const withLines = (item: ParsedItem, lines: Record<string, string>): ParsedItem => ({
    ...item,
    properties: [
      ...item.properties.filter((p) => !(p.name in lines)),
      ...Object.entries(lines).map(([name, value]) => ({ name, value, augmented: false })),
    ],
  });
  const weapon = (physical: string, crit: string, speed: string) =>
    withLines(victory, {
      "Physical Damage": physical,
      "Critical Hit Chance": crit,
      "Attacks per Second": speed,
    });

  it("reads the game's text against a PoB item with the same lines, and agrees from both sides", () => {
    const mine = weapon("12-30", "14.00%", "1.84");
    const theirs = weapon("10-26", "14.00%", "1.60");

    expect(annotate(mine, theirs).marks.get("Physical Damage")).toEqual({
      tone: "better",
      deltas: [3],
    });
    expect(annotate(theirs, mine).marks.get("Physical Damage")).toEqual({
      tone: "worse",
      deltas: [-3],
    });
    expect(annotate(mine, theirs).marks.get("Attacks per Second")).toEqual({
      tone: "better",
      deltas: [0.24],
    });
  });

  it("leaves a line that is the same on both items unmarked", () => {
    const marks = annotate(
      weapon("10-26", "14.00%", "1.84"),
      weapon("10-26", "14.00%", "1.84"),
    ).marks;

    expect(marks.has("Physical Damage")).toBe(false);
    expect(marks.has("Critical Hit Chance")).toBe(false);
  });

  it("compares elemental damage by the average of all its ranges", () => {
    const high = withLines(victory, { "Elemental Damage": "5-6 (cold), 2-23 (lightning)" });
    const low = withLines(victory, { "Elemental Damage": "12-21 (fire), 1-3 (cold)" });

    // 5.5 + 12.5 = 18 against 16.5 + 2 = 18.5
    expect(annotate(high, low).marks.get("Elemental Damage")).toEqual({
      tone: "worse",
      deltas: [-0.5],
    });
  });

  it("marks nothing when only one item has the line", () => {
    const bare = { ...victory, properties: [] };
    expect(annotate(weapon("10-26", "14.00%", "1.84"), bare).marks.has("Physical Damage")).toBe(
      false,
    );
  });
});
