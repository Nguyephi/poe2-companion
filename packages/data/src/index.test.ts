import { describe, expect, it } from "vitest";
import { baseItem, baseItemVariants, DATA_VERSION, GAME_CLASSES, itemClassOf } from "./index";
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
