import { describe, expect, it } from "vitest";
import {
  baseItem,
  baseItemVariants,
  DATA_VERSION,
  GAME_CLASSES,
  isLocalLine,
  itemClassOf,
  localMods,
  weaponBase,
} from "./index";
import snapshot from "../data/1.0.0.5.3/base-items.json";

describe("DATA_VERSION", () => {
  it("names the game patch the snapshot was taken from", () => {
    expect(DATA_VERSION).toMatch(/^\d+\.\d+\.\d+\.\d+\.\d+$/);
  });
});

describe("baseItem", () => {
  it("gives a weapon base its damage, critical chance and attack time", () => {
    const knife = baseItem("Skinning Knife");

    expect(knife?.itemClass).toBe("Daggers");
    expect(knife?.properties).toMatchObject({
      physical_damage_min: 8,
      physical_damage_max: 21,
      critical_strike_chance: 1400,
      attack_time: 588,
    });
    expect(knife?.requirements).toEqual({ level: 16, str: 0, dex: 21, int: 16 });
  });

  it("gives an armour base its defences", () => {
    expect(baseItem("Guarded Helm")?.properties).toMatchObject({
      armour: { min: 42, max: 42 },
      evasion: { min: 34, max: 34 },
    });
  });

  it("has a charm in the Charms class and a life flask in Life Flasks", () => {
    expect(itemClassOf("Thawing Charm")).toBe("Charms");
    expect(itemClassOf("Lesser Life Flask")).toBe("Life Flasks");
  });

  it("does not pick one of several different bases that share a name", () => {
    expect(baseItemVariants("Studded Boots").length).toBeGreaterThan(1);
    expect(baseItem("Studded Boots")).toBeUndefined();
    expect(baseItemVariants("Skinning Knife")).toHaveLength(1);
  });

  it("gives no class to a name used by two classes", () => {
    expect(itemClassOf("Energy Blade")).toBeUndefined();
  });

  it("has no internal or unreleased bases, and every class has at least one base", () => {
    const names = (snapshot as { name: string }[]).map((item) => item.name);

    expect(names.filter((name) => name.startsWith("["))).toEqual([]);
    expect(names).not.toContain("Keyblade");
    for (const itemClass of GAME_CLASSES) {
      expect(snapshot.some((item) => item.itemClass === itemClass)).toBe(true);
    }
  });

  it("is undefined for a name it does not know, and for a prototype name", () => {
    expect(baseItem("Not A Base")).toBeUndefined();
    expect(baseItem("constructor")).toBeUndefined();
    expect(itemClassOf("")).toBeUndefined();
  });
});

describe("isLocalLine on the real snapshot", () => {
  // The lines of the Victory Impaler (packages/items/fixtures), a rare dagger.
  it.each([
    "23% increased Physical Damage",
    "Adds 5 to 6 Cold Damage",
    "Adds 1 to 13 Lightning Damage",
    "8% increased Attack Speed",
    "+30 to Accuracy Rating",
    "Causes 31% increased Stun Buildup",
  ])("%s is local on a dagger", (line) => {
    expect(isLocalLine(line, "Daggers")).toBe(true);
  });

  it("is not local for lines that change the character, or on a ring", () => {
    expect(isLocalLine("+30 to maximum Life", "Daggers")).toBe(false);
    expect(isLocalLine("+30 to Accuracy Rating", "Rings")).toBe(false);
    expect(isLocalLine("10% increased Light Radius", "Daggers")).toBe(false);
    expect(isLocalLine("+30 to maximum Mana", "Sceptres")).toBe(false);
    expect(isLocalLine("+30 to Accuracy Rating", "Wands")).toBe(false);
  });
});

describe("localMods", () => {
  it("is a small list of rollable gear mods", () => {
    expect(localMods.length).toBeGreaterThan(100);
    expect(localMods.every((mod) => mod.stats.some((s) => s.id.startsWith("local_")))).toBe(true);
  });
});

describe("weaponBase", () => {
  it("gives a plain weapon base its numbers and nothing hidden", () => {
    expect(weaponBase("Skinning Knife")).toEqual({
      physicalMin: 8,
      physicalMax: 21,
      criticalHitChance: 1400,
      attackTime: 588,
      baseDamageAs: {},
      addedBase: {},
    });
  });

  it("gives the Crone Knife its hidden 25% cold (the Carrion Stinger's base)", () => {
    expect(weaponBase("Crone Knife")).toEqual({
      physicalMin: 6,
      physicalMax: 13,
      criticalHitChance: 1700,
      attackTime: 556,
      baseDamageAs: { cold: 25 },
      addedBase: {},
    });
  });

  it("gives nothing for a name with differing variants, an armour base or an unknown name", () => {
    expect(baseItemVariants("Runemastered Torment Club").length).toBeGreaterThan(1);
    expect(weaponBase("Runemastered Torment Club")).toBeUndefined();
    expect(weaponBase("Guarded Helm")).toBeUndefined();
    expect(weaponBase("Nonexistent")).toBeUndefined();
  });
});

describe("weaponBase with hidden added damage", () => {
  it("gives the Cultist Bow its hidden added chaos damage", () => {
    expect(weaponBase("Cultist Bow")?.addedBase).toEqual({ chaos: { min: 7, max: 19 } });
  });

  it("keeps a minimum of 0, several types, and a count of 43 bases with hidden damage", () => {
    expect(weaponBase("Runeforged Sturdy Crossbow")?.addedBase).toEqual({
      lightning: { min: 0, max: 67 },
    });
    expect(weaponBase("Runeforged Crescent Quarterstaff")?.baseDamageAs).toEqual({
      cold: 50,
      lightning: 50,
    });
    expect((snapshot as { hiddenDamage?: unknown }[]).filter((b) => b.hiddenDamage)).toHaveLength(
      43,
    );
  });

  it("returns copies, not the snapshot's own objects", () => {
    const first = weaponBase("Crone Knife");
    if (first) first.baseDamageAs.cold = 99;
    expect(weaponBase("Crone Knife")?.baseDamageAs).toEqual({ cold: 25 });
  });
});
