import { parseStatLine, tally } from "@poe2/engine";
import { passiveTree } from "@poe2/data/passive-tree";
import { describe, expect, it } from "vitest";

const lines = [...new Set(passiveTree.nodes.flatMap((node) => node.stats))];

describe("the stat tally on the real tree", () => {
  it("reads every distinct line of the tree and writes it back the same", () => {
    const wrong: string[] = [];
    for (const line of lines) {
      const rows = tally([line]);
      // Attribute choices are labelled as choices; a line that sums to nothing has no row.
      const text = rows[0]?.text.replace(" (your choice)", "");
      if (rows.length !== 1 || text !== line) wrong.push(`${line}  =>  ${rows[0]?.text}`);
    }
    expect(wrong.slice(0, 15)).toEqual([]);
  });

  it("finds a value in most lines, and keeps the others whole", () => {
    const without = lines.filter((line) => parseStatLine(line)?.values.length === 0);
    expect(without.length).toBeLessThan(lines.length * 0.25);
    expect(without.every((line) => tally([line, line])[0]?.text.endsWith("(×2)"))).toBe(true);
  });

  it("adds up a whole allocation: the first 400 nodes", () => {
    const some = passiveTree.nodes.slice(0, 400).flatMap((node) => node.stats);
    const rows = tally(some);
    expect(rows.length).toBeGreaterThan(20);
    expect(new Set(rows.map((row) => row.key)).size).toBe(rows.length);
  });
});

describe("what the tally reads from some unusual real lines", () => {
  const table: [string, number[]][] = [
    ["15% increased Strength", [15]],
    ["+8 to Dexterity", [8]],
    ["4% reduced Skill Effect Duration", [-4]],
    ["25% less Magnitude of Shock you inflict", [-25]],
    ["Adds 1 to 7 Lightning damage to Attacks", [1, 7]],
    ["Gain 25% of Cold Damage as Extra Fire Damage against Frozen targets", [25]],
    ["+2% to Maximum Fire Resistance if you have at least 5 Red Support Gems Socketed", [2]],
    ["100 Passive Skill Points become Weapon Set Skill Points", []],
  ];
  it.each(table)("%s", (line, values) => {
    expect(parseStatLine(line)?.values).toEqual(values);
  });

  it("is in the tree as written, so these examples are real", () => {
    for (const [line] of table) expect(lines).toContain(line);
  });
});
