import { readPobBuild } from "@poe2/items";
import { describe, expect, it } from "vitest";
import mods from "../../../../packages/data/data/1.0.0.5.3/mods.json";
import { SAMPLE_XML } from "@/test/pob";
import { gearLines, ON_ARMOUR, ON_WEAPONS } from "./gear-lines";

const equipped = readPobBuild(SAMPLE_XML).equipped;
const only = (slot: string) => gearLines(equipped.filter((e) => e.slot === slot));

describe("gearLines", () => {
  it("knows every line the game's mod data marks as changing only the item", () => {
    const known = new Set([...ON_WEAPONS, ...ON_ARMOUR]);
    const local = new Set(mods.flatMap((mod) => mod.lines));
    expect([...local].filter((line) => !known.has(line))).toEqual([]);
    expect([...known].filter((line) => !local.has(line))).toEqual([]);
  });

  it("keeps what boots give the character, and leaves out what they give themselves", () => {
    const { lines, left } = only("Boots");
    expect(lines).toEqual([
      "+39 to maximum Life",
      "+26 to maximum Mana",
      "+12% to Lightning Resistance",
    ]);
    expect(left).toBe(1);
  });

  it("leaves out a dagger's own damage and speed, and keeps its other lines", () => {
    const { lines } = only("Weapon 2");
    expect(lines.some((line) => /Attack Speed|^Adds|Physical Damage/.test(line))).toBe(false);
    expect(lines.some((line) => /Life per enemy killed/.test(line))).toBe(true);
  });

  it("keeps the same words on a ring, where they are about the character", () => {
    expect(only("Ring 1").lines).toContain("+61 to Accuracy Rating");
  });

  it("keeps a quiver's lines, though it sits in a weapon slot", () => {
    const [entry] = equipped.filter((e) => e.slot === "Weapon 2");
    const item = { ...entry!.item, baseType: "Broadhead Quiver" };
    expect(gearLines([{ slot: "Weapon 2", item }]).lines.join()).toMatch(/Attack Speed/);
  });

  it("knows a magic quiver, whose base is only within its name", () => {
    const [entry] = equipped.filter((e) => e.slot === "Weapon 2");
    const item = { ...entry!.item, baseType: null, name: "Sharp Broadhead Quiver of Skill" };
    expect(gearLines([{ slot: "Weapon 2", item }]).lines.join()).toMatch(/Attack Speed/);
  });

  it("counts neither flasks and charms nor bonded lines nor hidden modifiers", () => {
    expect(only("Flask 1").lines).toEqual([]);
    expect(only("Charm 1").lines).toEqual([]);
    expect(gearLines(equipped).lines.filter((line) => line.startsWith("Bonded"))).toEqual([]);
    const boots = equipped.find((e) => e.slot === "Boots")!;
    const hidden = { ...boots, item: { ...boots.item, unidentified: true } };
    expect(gearLines([hidden])).toEqual({ lines: [], left: 0 });
  });
});
