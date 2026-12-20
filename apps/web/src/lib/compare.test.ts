import { parseItem, readPobBuild, type ParsedItem } from "@poe2/items";
import { describe, expect, it } from "vitest";
import { fixture, SAMPLE_XML } from "@/test/pob";
import { annotateEquipped, annotateIncoming, isSameItem, slotsFor, statKey } from "./compare";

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

  it("never calls an unidentified item Equipped", () => {
    const hidden = parseItem(
      "Item Class: Helmets\nRarity: Rare\nGuarded Helm\n--------\nArmour: 62\n--------\nItem Level: 22\n--------\nUnidentified",
    );

    expect(isSameItem(hidden, hidden)).toBe(false);
  });
});

describe("annotateEquipped: the equipped item, as swapping to the appraised one would change it", () => {
  const ringWith = (...lines: string[]) =>
    parseItem(
      `Item Class: Rings\nRarity: Rare\nA\nIron Ring\n--------\nItem Level: 3\n--------\n${lines.join("\n")}`,
    );
  /** The mark on the equipped line "worn", when the appraised ring has "appraised". */
  const mark = (worn: string, appraised: string) =>
    annotateEquipped(ringWith(worn), ringWith(appraised)).marks.get(statKey(worn));

  it("is red with the gap when the appraised item has less, green when it has more", () => {
    // The user's example: equipped attack speed +4, appraised +2: equipping it lowers it.
    expect(mark("+4% increased Attack Speed", "+2% increased Attack Speed")).toEqual({
      tone: "worse",
      deltas: [-2],
    });
    expect(mark("+16 to Strength", "+20 to Strength")).toEqual({ tone: "better", deltas: [4] });
  });

  it("grays two different stats: chaos damage against fire damage", () => {
    const worn = ringWith("+4% increased Attack Speed", "Adds 2 Chaos Damage");
    const appraised = ringWith("+2% increased Attack Speed", "Adds 2 Fire Damage");
    const { marks } = annotateEquipped(worn, appraised);

    expect(marks.get(statKey("+4% increased Attack Speed"))?.tone).toBe("worse");
    expect(marks.get(statKey("Adds 2 Chaos Damage"))).toEqual({ tone: "neutral", deltas: [] });
    expect(annotateIncoming(worn, appraised).marks.get(statKey("Adds 2 Fire Damage"))).toEqual({
      tone: "neutral",
      deltas: [],
    });
  });

  it("gives no mark when the values are the same", () => {
    expect(mark("+16 to Strength", "+16 to Strength")).toBeUndefined();
  });

  it("reads a resistance going from positive to negative as lower", () => {
    expect(mark("+20% to Fire Resistance", "-10% to Fire Resistance")).toEqual({
      tone: "worse",
      deltas: [-30],
    });
  });

  it("reverses green and red for a stat that is worse when higher", () => {
    expect(mark("20% increased Mana Cost of Skills", "10% increased Mana Cost of Skills")).toEqual({
      tone: "better",
      deltas: [-10],
    });
    expect(mark("5% increased Damage taken", "10% increased Damage taken")).toEqual({
      tone: "worse",
      deltas: [5],
    });
    expect(mark("10% reduced Mana Cost of Skills", "5% reduced Mana Cost of Skills")).toEqual({
      tone: "worse",
      deltas: [-5],
    });
  });

  it("does not read a line about enemies as being about you", () => {
    expect(
      mark("Enemies have 5% increased Damage taken", "Enemies have 10% increased Damage taken")
        ?.tone,
    ).toBe("better");
  });

  it("does not guess for a 'reduced' line it does not know: gray with the number", () => {
    expect(mark("10% reduced Maximum Life", "5% reduced Maximum Life")).toEqual({
      tone: "neutral",
      deltas: [-5],
    });
  });

  it("colours a two-number line only when both numbers move the same way", () => {
    expect(mark("Adds 8 to 20 Fire Damage", "Adds 7 to 16 Fire Damage")).toEqual({
      tone: "worse",
      deltas: [-1, -4],
    });
    expect(mark("Adds 7 to 20 Fire Damage", "Adds 9 to 16 Fire Damage")).toEqual({
      tone: "neutral",
      deltas: [2, -4],
    });
  });

  it("reads a hyphen between numbers as a range, not a minus sign", () => {
    expect(mark("Adds 1-10 Damage", "Adds 1-12 Damage")).toEqual({
      tone: "better",
      deltas: [0, 2],
    });
  });

  it("is one stat when lines are worded the same: the total is read, under one key", () => {
    const { marks } = annotateEquipped(
      ringWith("+10 to Strength", "+10 to Strength"),
      ringWith("+15 to Strength"),
    );

    expect([...marks.keys()]).toEqual([statKey("+10 to Strength")]);
    expect(marks.get(statKey("+10 to Strength"))).toEqual({ tone: "worse", deltas: [-5] });
  });

  it("marks shared defences, with a thousands separator, and skips one only one item has", () => {
    const armoured = (value: string) => ({
      ...ringWith("+1 to Strength"),
      properties: [{ name: "Armour", value, augmented: false }],
    });

    expect(annotateEquipped(armoured("1,204"), armoured("1,200")).marks.get("Armour")).toEqual({
      tone: "worse",
      deltas: [-4],
    });
    expect(annotateEquipped(armoured("50"), ringWith("+1 to Strength")).marks.has("Armour")).toBe(
      false,
    );
  });

  it("marks the PoB helmet against a better copy: green defence and modifier", () => {
    const appraised = parseItem(
      helmet
        .replace("+17(11-19) to maximum Life", "+21(11-19) to maximum Life")
        .replace("Armour: 50", "Armour: 62"),
    );
    const { marks } = annotateEquipped(equipped("Helmet"), appraised);

    expect(marks.get("Armour")).toEqual({ tone: "better", deltas: [12] });
    expect(marks.get(statKey("+17 to maximum Life"))).toEqual({ tone: "better", deltas: [4] });
  });

  it("grays what only the worn dagger has", () => {
    const { marks } = annotateEquipped(equipped("Weapon 2"), carrion);

    expect(marks.get(statKey("+30 to Accuracy Rating"))).toEqual({ tone: "neutral", deltas: [] });
  });

  it("gives no modifier marks when the appraised item is unidentified", () => {
    const hidden = parseItem(
      "Item Class: Helmets\nRarity: Rare\nGuarded Helm\n--------\nArmour: 62\n--------\nItem Level: 22\n--------\nUnidentified",
    );
    const { marks } = annotateEquipped(equipped("Helmet"), hidden);

    expect([...marks.keys()]).toEqual(["Armour"]);
    expect([...annotateIncoming(equipped("Helmet"), hidden).marks.keys()]).toEqual(["Armour"]);
  });
});

describe("annotateIncoming: the appraised item's lines, so both cards read alike", () => {
  const ringWith = (...lines: string[]) =>
    parseItem(
      `Item Class: Rings\nRarity: Rare\nA\nIron Ring\n--------\nItem Level: 3\n--------\n${lines.join("\n")}`,
    );

  it("gives a shared stat the same verdict and change as on the equipped card", () => {
    const worn = ringWith("+4% increased Attack Speed", "Adds 2 Chaos Damage");
    const appraised = ringWith("+2% increased Attack Speed", "Adds 2 Fire Damage");
    const { marks } = annotateIncoming(worn, appraised);

    expect(marks.get(statKey("+2% increased Attack Speed"))).toEqual({
      tone: "worse",
      deltas: [-2],
    });
    expect(marks.get(statKey("Adds 2 Fire Damage"))).toEqual({ tone: "neutral", deltas: [] });
    expect(marks.has(statKey("Adds 2 Chaos Damage"))).toBe(false);
  });
});
