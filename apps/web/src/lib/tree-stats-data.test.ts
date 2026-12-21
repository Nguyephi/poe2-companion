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

  it("adds a whole allocation: the sample build's nodes", () => {
    const some = passiveTree.nodes.slice(0, 400).flatMap((node) => node.stats);
    const rows = tally(some);
    expect(rows.length).toBeGreaterThan(20);
    expect(new Set(rows.map((row) => row.key)).size).toBe(rows.length);
  });
});
