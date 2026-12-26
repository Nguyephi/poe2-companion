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

describe("what is not a value", () => {
  it("does not take a time or a count at the start of a line for the value", () => {
    const line =
      "4 seconds after being Damaged by an Enemy Hit, take Damage equal to 30% of that Hit's Damage";
    expect(parseStatLine(line)).toMatchObject({ values: [30] });
    expect(parseStatLine(line)?.key).toContain("4 seconds");
    expect(
      parseStatLine("100 Passive Skill Points become Weapon Set Skill Points")?.values,
    ).toEqual([]);
  });

  it("keeps a line that sets a figure whole, so two of them never read as a sum", () => {
    expect(text(tally(["Defend with 200% of Armour", "Defend with 200% of Armour"]))).toEqual([
      "Defend with 200% of Armour (×2)",
    ]);
  });

  it("nets reduced against increased wherever the number sits", () => {
    expect(
      text(tally(["Minions deal 20% increased Damage", "Minions deal 10% reduced Damage"])),
    ).toEqual(["Minions deal 10% increased Damage"]);
    expect(text(tally(["Minions deal 5% reduced Damage"]))).toEqual([
      "Minions deal 5% reduced Damage",
    ]);
  });
});

describe("groups, from what a line is about", () => {
  const table: [string, string][] = [
    ["25% increased Attack Damage while on Low Life", "Offence"],
    ["20% increased Cast Speed when on Low Life", "Offence"],
    ["2% increased Spell Damage per 10 Strength", "Offence"],
    ["4% increased Attack Speed while you have a Totem", "Offence"],
    ["Damage Penetrates 10% Fire Resistance", "Offence"],
    ["Enemies you Curse have -3% to Chaos Resistance", "Offence"],
    ["100 Passive Skill Points become Weapon Set Skill Points", "Other"],
    ["Minions deal 10% increased Damage", "Minions"],
    ["+10% to Cold Resistance", "Resistances"],
    ["10% increased maximum Life", "Life, mana and defences"],
  ];
  it.each(table)("%s is %s", (line, group) => {
    expect(tally([line])[0]?.group).toBe(group);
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

  it("says whether a stat with no value was gained, lost, or only counted differently", () => {
    const gained = compareTallies(tally(["Cannot be Frozen"]), tally([]));
    const lost = compareTallies(tally([]), tally(["Cannot be Frozen"]));
    const fewer = compareTallies(
      tally(["Cannot be Frozen"]),
      tally(["Cannot be Frozen", "Cannot be Frozen"]),
    );
    expect(gained.map((row) => row.status)).toEqual(["added"]);
    expect(lost.map((row) => row.status)).toEqual(["removed"]);
    expect(fewer.map((row) => row.status)).toEqual(["changed"]);
    expect(compareTallies(tally(["+8 to Dexterity"]), tally(["+3 to Dexterity"]))[0]?.status).toBe(
      "changed",
    );
  });

  it("gives the same sums and no changes whatever order decimals are added in", () => {
    const lines = ["0.1% increased A", "0.2% increased A", "0.5% increased A"];
    expect(tally(lines)).toEqual(tally([...lines].reverse()));
    expect(compareTallies(tally(lines), tally([...lines].reverse()))).toEqual([]);
    expect(tally(["0.1% increased A", "0.2% increased A", "0.3% reduced A"])).toEqual([]);
  });

  it("shows a range that changed, and one that went", () => {
    const one = tally(["Adds 1 to 7 Lightning damage to Attacks"]);
    const two = tally([
      "Adds 1 to 7 Lightning damage to Attacks",
      "Adds 2 to 3 Lightning damage to Attacks",
    ]);
    expect(compareTallies(two, one)[0]?.change).toEqual([2, 3]);
    expect(compareTallies(tally([]), one)[0]).toMatchObject({
      status: "removed",
      change: [-1, -7],
    });
  });
});
