import { describe, expect, it } from "vitest";
import { themeOf } from "./node-theme";

describe("themeOf", () => {
  it.each([
    ["15% increased Fire Damage", "fire"],
    ["10% increased Freeze Buildup", "cold"],
    ["15% increased chance to Shock", "lightning"],
    ["12% increased Chaos Damage", "chaos"],
    ["3% increased maximum Life", "life"],
    ["10% increased Mana Regeneration Rate", "mana"],
    ["20% increased maximum Energy Shield", "mana"],
    ["15% increased Evasion Rating", "dexterity"],
    ["3% increased Attack Speed", "dexterity"],
    ["15% increased Armour", "physical"],
    ["+5 to any Attribute", "other"],
    ["Minions deal 10% increased Damage", "minion"],
  ])("reads %s as %s", (line, theme) => {
    expect(themeOf([line])).toBe(theme);
  });

  it("is other for a node with no text", () => {
    expect(themeOf([])).toBe("other");
  });
});
