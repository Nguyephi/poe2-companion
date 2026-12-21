import { describe, expect, it } from "vitest";
import { compareTallies, parseStatLine, tally, type StatRow } from "./stat-tally";

const text = (rows: readonly StatRow[]) => rows.map((row) => row.text);

describe("parseStatLine", () => {
  it("reads the value out of a percentage line, and leaves the rest as the key", () => {
    expect(parseStatLine("15% increased Strength")).toMatchObject({
      key: "#% increased Strength",
      values: [15],
      kind: "increased",
    });
    expect(parseStatLine("+8 to Dexterity")).toMatchObject({
      key: "+# to Dexterity",
      values: [8],
      kind: "flat",
    });
  });

  it("makes reduced the negative of increased, and less the negative of more", () => {
    expect(parseStatLine("4% reduced Skill Effect Duration")).toMatchObject({
      key: "#% increased Skill Effect Duration",
      values: [-4],
    });
    expect(parseStatLine("25% less Magnitude of Shock you inflict")).toMatchObject({
      key: "#% more Magnitude of Shock you inflict",
      values: [-25],
      kind: "more",
    });
  });

  it("reads a range as two values", () => {
    expect(parseStatLine("Adds 1 to 7 Lightning damage to Attacks")).toMatchObject({
      key: "Adds # to # Lightning damage to Attacks",
      values: [1, 7],
    });
  });

  it("keeps a number that is not the value in the key, so different ones are never summed", () => {
    const a = parseStatLine(
      "+2% to Maximum Fire Resistance if you have at least 5 Red Support Gems Socketed",
    );
    const b = parseStatLine(
      "+2% to Maximum Fire Resistance if you have at least 6 Red Support Gems Socketed",
    );
    expect(a?.values).toEqual([2]);
    expect(a?.key).not.toBe(b?.key);
  });

  it("will not guess a value in a line with no clear one", () => {
    expect(parseStatLine("Every 3 seconds, Cannot be Stunned")).toMatchObject({
      key: "Every 3 seconds, Cannot be Stunned",
      values: [],
      kind: "other",
    });
    expect(parseStatLine("Cannot be Frozen")?.values).toEqual([]);
  });

  it("gives nothing for a blank line", () => {
    expect(parseStatLine("  ")).toBeNull();
  });
});

describe("tally", () => {
  it("adds the same stat from different nodes", () => {
    const rows = tally(["15% increased Strength", "10% increased Strength", "+8 to Dexterity"]);
    expect(text(rows)).toContain("25% increased Strength");
    expect(text(rows)).toContain("+8 to Dexterity");
  });

  it("sets reduced against increased, and shows the sign the sum has", () => {
    expect(text(tally(["10% increased Armour", "4% reduced Armour"]))).toEqual([
      "6% increased Armour",
    ]);
    expect(text(tally(["4% increased Armour", "10% reduced Armour"]))).toEqual([
      "6% reduced Armour",
    ]);
    expect(tally(["5% increased Armour", "5% reduced Armour"])).toEqual([]);
  });

  it("adds both numbers of a range", () => {
    expect(
      text(
        tally([
          "Adds 1 to 7 Lightning damage to Attacks",
          "Adds 2 to 10 Lightning damage to Attacks",
        ]),
      ),
    ).toEqual(["Adds 3 to 17 Lightning damage to Attacks"]);
  });

  it("keeps different conditions apart", () => {
    const rows = tally(["10% increased Damage", "10% increased Damage while Shapeshifted"]);
    expect(rows).toHaveLength(2);
  });

  it("counts a line without a value once per time it appears, and keeps its words", () => {
    const rows = tally(["Cannot be Frozen", "Cannot be Frozen", "Cannot be Stunned"]);
    expect(text(rows)).toEqual(["Cannot be Frozen (×2)", "Cannot be Stunned"]);
  });

  it("puts each row in a group, and sorts by group then name", () => {
    const rows = tally([
      "+8 to Dexterity",
      "10% increased Attack Speed",
      "+10% to Cold Resistance",
      "12% increased maximum Life",
      "Minions deal 10% increased Damage",
      "5% increased Light Radius",
    ]);
    const group = (needle: string) => rows.find((row) => row.text.includes(needle))?.group;
    expect(group("Dexterity")).toBe("Attributes");
    expect(group("Attack Speed")).toBe("Offence");
    expect(group("Cold Resistance")).toBe("Resistances");
    expect(group("maximum Life")).toBe("Life, mana and defences");
    expect(group("Minions")).toBe("Minions");
    expect(group("Light Radius")).toBe("Other");
  });

  it("shows an attribute choice as a choice, not as a stat", () => {
    expect(text(tally(["+5 to any Attribute", "+5 to any Attribute"]))).toEqual([
      "+10 to any Attribute (your choice)",
    ]);
  });

  it("is the same whatever order the lines come in", () => {
    const lines = ["1% increased A", "+2 to B", "3% more C", "Cannot D"];
    expect(tally(lines)).toEqual(tally([...lines].reverse()));
  });
});

describe("compareTallies", () => {
  it("lists what changed against the other tally, and nothing that did not", () => {
    const before = tally(["10% increased Armour", "+8 to Dexterity"]);
    const after = tally(["15% increased Armour", "+8 to Dexterity", "5% increased Attack Speed"]);
    const rows = compareTallies(after, before);

    expect(rows.map((row) => [row.text, row.change])).toEqual([
      ["5% increased Attack Speed", [5]],
      ["15% increased Armour", [5]],
    ]);
  });

  it("shows a stat the plan lost, with the amount it lost", () => {
    const rows = compareTallies(tally([]), tally(["+8 to Dexterity"]));
    expect(rows).toEqual([
      expect.objectContaining({ key: "+# to Dexterity", values: [0], change: [-8] }),
    ]);
    expect(rows[0]?.text).toBe("+0 to Dexterity");
  });
});
