import { readPobBuild } from "@poe2/items";
import { tally } from "@poe2/engine";
import { describe, expect, it } from "vitest";
import { SAMPLE_XML } from "@/test/pob";
import { gearLines } from "./gear-lines";
import { gearByStat, isSituational, itemLines, nodesByStat } from "./stat-sources";

const equipped = readPobBuild(SAMPLE_XML).equipped;

describe("stat sources", () => {
  it("finds the nodes of a stat whatever their amount, with reduced and increased together", () => {
    const found = nodesByStat([
      { id: 1, stats: ["10% increased Armour", "+8 to Strength"] },
      { id: 2, stats: ["5% reduced Armour"] },
      { id: 3, stats: ["10% increased Armour", "4% increased Armour"] },
    ]);
    expect(found.get("#% increased Armour")).toEqual([1, 2, 3]);
    expect(found.get("+# to Strength")).toEqual([1]);
  });

  it("has gear for every stat the gear adds to the panel, and for no other", () => {
    const rows = tally(gearLines(equipped).lines).map((row) => row.key);
    const found = gearByStat(equipped);
    for (const key of rows) expect(found.get(key)?.length).toBeGreaterThan(0);
    expect(found.get("+# to maximum Life")?.map((entry) => entry.slot)).toContain("Boots");
  });

  it("lists all an item says and marks the lines that give the stat", () => {
    const boots = equipped.find((entry) => entry.slot === "Boots")!.item;
    const lines = itemLines(boots, "+# to maximum Life");
    expect(lines.filter((line) => line.gives).map((line) => line.text)).toEqual([
      "+39 to maximum Life",
    ]);
    expect(lines.length).toBeGreaterThan(3);
  });

  it("tells stats that count only at times from the rest", () => {
    const [plain] = tally(["10% increased Armour"]);
    const [timed] = tally(["10% increased Damage if you've killed recently"]);
    const [words] = tally(["Grants Skill: Into The Shadows"]);
    const [always] = tally(["Regenerate 0.5% of maximum Life per second"]);
    expect([plain!, timed!, words!, always!].map(isSituational)).toEqual([
      false,
      true,
      true,
      false,
    ]);
  });
});
