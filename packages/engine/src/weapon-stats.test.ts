import { describe, expect, it } from "vitest";
import { isLocalLine, weaponBase as dataWeaponBase } from "@poe2/data";
import { decodePobCode, parseItem, readPobBuild, readPobItem, type ParsedItem } from "@poe2/items";
import victoryCopy from "../../items/fixtures/rare-dagger-victory-impaler-ctrl-alt-c.txt?raw";
import carrionCopy from "../../items/fixtures/rare-dagger-carrion-stinger-ctrl-alt-c.txt?raw";
import pobCode from "../../items/fixtures/pob2-code-shadow-assassin-lvl25.txt?raw";
import { weaponStats, type WeaponBase, type WeaponItem } from "./weapon-stats";

const daggerLocal = (line: string) => isLocalLine(line, "Daggers");

function base(name: string): WeaponBase {
  const found = dataWeaponBase(name);
  if (!found) throw new Error(`No weapon base ${name}`);
  return found;
}

const pobBuild = readPobBuild(await decodePobCode(pobCode));
function pobWeapon(name: string): ParsedItem {
  const found = pobBuild.equipped.find((e) => e.item.name === name);
  if (!found) throw new Error(`No ${name} in the PoB code`);
  return found.item;
}

const line = (text: string) => ({ text });
const mods = (...texts: string[]) => [{ lines: texts.map(line) }];
const item = (parts: Partial<WeaponItem> = {}): WeaponItem => ({
  quality: null,
  implicits: [],
  explicits: [],
  runes: [],
  enchants: [],
  ...parts,
});

// Skinning Knife and Crone Knife as in the patch 1.0.0.5.3 data; the golden tests use the data.
const skinningKnife: WeaponBase = {
  physicalMin: 8,
  physicalMax: 21,
  criticalHitChance: 1400,
  attackTime: 588,
  baseDamageAs: {},
  addedBase: {},
};

const VICTORY = {
  physical: { min: 10, max: 26 },
  elemental: [
    { type: "cold", min: 5, max: 6 },
    { type: "lightning", min: 2, max: 23 },
  ],
  chaos: null,
  criticalHitChance: 14,
  attacksPerSecond: 1.84,
};

const CARRION = {
  physical: { min: 11, max: 25 },
  elemental: [
    { type: "fire", min: 12, max: 21 },
    { type: "cold", min: 1, max: 3 },
  ],
  chaos: null,
  criticalHitChance: 17,
  attacksPerSecond: 1.8,
};

describe("weaponStats: the data matches the bases the golden tests assume", () => {
  it("has Skinning Knife and Crone Knife", () => {
    expect(base("Skinning Knife")).toEqual(skinningKnife);
    expect(base("Crone Knife")).toMatchObject({
      physicalMin: 6,
      physicalMax: 13,
      criticalHitChance: 1700,
      attackTime: 556,
      baseDamageAs: { cold: 25 },
    });
  });
});

describe("weaponStats: golden test, Victory Impaler (Skinning Knife)", () => {
  it("reproduces the in-game copy from the copy's own lines", () => {
    const stats = weaponStats(parseItem(victoryCopy), base("Skinning Knife"), daggerLocal);
    expect(stats).toMatchObject(VICTORY);
    expect(stats?.unclassified).toEqual([]);
  });

  it("reproduces it from hand-written lines", () => {
    const stats = weaponStats(
      item({
        explicits: mods(
          "23% increased Physical Damage",
          "Adds 5 to 6 Cold Damage",
          "Adds 1 to 13 Lightning Damage",
          "8% increased Attack Speed",
        ),
        runes: [line("Adds 1 to 10 Lightning Damage")],
      }),
      skinningKnife,
      daggerLocal,
    );
    expect(stats).toMatchObject(VICTORY);
  });

  it("gives the same result from the PoB2 code", () => {
    expect(weaponStats(pobWeapon("Victory Impaler"), base("Skinning Knife"), daggerLocal)).toEqual(
      weaponStats(parseItem(victoryCopy), base("Skinning Knife"), daggerLocal),
    );
  });

  it("gives the same result from one PoB item's text (readPobItem)", () => {
    const fromPob = readPobItem(`Rarity: RARE
Victory Impaler
Skinning Knife
Item Level: 20
Quality: 0
Sockets: S
LevelReq: 16
Implicits: 3
{enchant}{rune}Adds 1 to 10 Lightning Damage
{enchant}{rune}Bonded: 30% increased Magnitude of Shock you inflict
{tags:resource,life}{range:0.5}Gain (8-12) Life per enemy killed
{tags:physical_damage,damage,physical,attack}{prefix}{range:0.75}(20-24)% increased Physical Damage
{tags:elemental_damage,damage,elemental,cold,attack}{prefix}Adds 5 to 6 Cold Damage
{tags:elemental_damage,damage,elemental,lightning,attack}{prefix}{range:0}Adds 1 to (13-19) Lightning Damage
{tags:physical_damage,damage,physical,attack}{prefix}{range:0.36}+(21-46) to Accuracy Rating
{tags:attack,speed}{suffix}{range:0}(8-10)% increased Attack Speed
{tags:resource,life,attack}{suffix}Grants 2 Life per Enemy Hit
{suffix}{range:0}Causes (31-40)% increased Stun Buildup`);
    expect(weaponStats(fromPob, base("Skinning Knife"), daggerLocal)).toMatchObject(VICTORY);
  });
});

describe("weaponStats: golden test, Carrion Stinger (Crone Knife, 25% of base damage is cold)", () => {
  it("reproduces the in-game copy; the global elemental line changes nothing", () => {
    const stats = weaponStats(parseItem(carrionCopy), base("Crone Knife"), daggerLocal);
    expect(stats).toMatchObject(CARRION);
    // "29% increased Elemental Damage with Attacks" is not a weapon-stat line at all.
    expect(stats?.unclassified).toEqual([]);
  });

  it("gives the same result from the PoB2 code (with its Bonded rune line)", () => {
    const fromPob = pobWeapon("Carrion Stinger");
    expect(fromPob.runes.map((r) => r.text)).toContain("Bonded: 30% increased Ignite Magnitude");
    expect(weaponStats(fromPob, base("Crone Knife"), daggerLocal)).toMatchObject(CARRION);
  });
});

describe("weaponStats: rounding", () => {
  it("rounds physical at the end (9.84 -> 10, 25.83 -> 26)", () => {
    const stats = weaponStats(
      item({ explicits: mods("23% increased Physical Damage") }),
      skinningKnife,
      daggerLocal,
    );
    expect(stats?.physical).toEqual({ min: 10, max: 26 });
  });

  it("floors each part of the base split (13 x 75% = 9.75 -> 9)", () => {
    const stats = weaponStats(item(), base("Crone Knife"), daggerLocal);
    expect(stats?.physical).toEqual({ min: 4, max: 9 });
    expect(stats?.elemental).toEqual([{ type: "cold", min: 1, max: 3 }]);
  });

  it("rounds attacks per second to 2 dp (1.7986 -> 1.80, 1.8367 -> 1.84)", () => {
    expect(weaponStats(item(), base("Crone Knife"), daggerLocal)?.attacksPerSecond).toBe(1.8);
    const faster = item({ explicits: mods("8% increased Attack Speed") });
    expect(weaponStats(faster, skinningKnife, daggerLocal)?.attacksPerSecond).toBe(1.84);
  });

  it("rounds an exact .5 up, with no float error (25 x 1.82 = 45.5 -> 46)", () => {
    const flat = { ...skinningKnife, physicalMin: 25, physicalMax: 25 };
    const stats = weaponStats(
      item({ explicits: mods("82% increased Physical Damage") }),
      flat,
      daggerLocal,
    );
    expect(stats?.physical).toEqual({ min: 46, max: 46 });
  });

  it("matches exact rational rounding for every base 1-200 and increased 1-300", () => {
    const wrong: string[] = [];
    for (let b = 1; b <= 200; b++) {
      const flat = { ...skinningKnife, physicalMin: b, physicalMax: b };
      for (let inc = 1; inc <= 300; inc++) {
        // round(b x (100 + inc) / 100), half up, in exact integer arithmetic.
        const exact = Number((BigInt(b) * BigInt(100 + inc) * 2n + 100n) / 200n);
        const got = weaponStats(
          item({ explicits: mods(`${inc}% increased Physical Damage`) }),
          flat,
          () => true,
        )?.physical?.min;
        if (got !== exact) wrong.push(`${b} x ${inc}%: ${got} (exact ${exact})`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it("rounds attacks per second at an exact .5 up (800 ms, 2% -> 1.275 -> 1.28)", () => {
    const slow = { ...skinningKnife, attackTime: 800 };
    const stats = weaponStats(
      item({ explicits: mods("2% increased Attack Speed") }),
      slow,
      () => true,
    );
    expect(stats?.attacksPerSecond).toBe(1.28);
  });

  it("rounds critical hit chance at an exact .5 up (12.5 x 1.13 = 14.125 -> 14.13)", () => {
    const base125 = { ...skinningKnife, criticalHitChance: 1250 };
    const stats = weaponStats(
      item({ explicits: mods("13% increased Critical Hit Chance") }),
      base125,
      () => true,
    );
    expect(stats?.criticalHitChance).toBe(14.13);
  });

  it("handles percentages with decimals (7.5% increased Attack Speed)", () => {
    // 1000 / 588 x 1.075 = 1.8282 -> 1.83
    const stats = weaponStats(
      item({ explicits: mods("7.5% increased Attack Speed") }),
      skinningKnife,
      () => true,
    );
    expect(stats?.attacksPerSecond).toBe(1.83);
  });

  it("scales critical hit chance by local increased crit and rounds to 2 dp", () => {
    const stats = weaponStats(
      item({ explicits: mods("33% increased Critical Hit Chance") }),
      skinningKnife,
      daggerLocal,
    );
    // 14 x 1.33 = 18.62
    expect(stats?.criticalHitChance).toBe(18.62);
  });
});

describe("weaponStats: other cases", () => {
  it("returns the bare base when the item has no mods", () => {
    expect(weaponStats(item(), skinningKnife, daggerLocal)).toEqual({
      physical: { min: 8, max: 21 },
      elemental: [],
      chaos: null,
      criticalHitChance: 14,
      attacksPerSecond: 1.7,
      dps: { physical: 14.5 * 1.7, elemental: 0, chaos: 0, total: 14.5 * 1.7 },
      unclassified: [],
      unsupported: [],
      unverified: false,
    });
  });

  it("lists a rune line the classifier rejects as unclassified", () => {
    const stats = weaponStats(
      item({ runes: [line("Adds 1 to 10 Lightning Damage")] }),
      skinningKnife,
      () => false,
    );
    expect(stats?.elemental).toEqual([]);
    expect(stats?.unclassified).toEqual(["Adds 1 to 10 Lightning Damage"]);
  });

  it("does not apply a line the classifier rejects, and lists it", () => {
    const stats = weaponStats(
      item({ explicits: mods("23% increased Physical Damage", "Adds 2 to 4 Chaos Damage") }),
      skinningKnife,
      (text) => text !== "23% increased Physical Damage",
    );
    expect(stats?.physical).toEqual({ min: 8, max: 21 });
    expect(stats?.chaos).toEqual({ min: 2, max: 4 });
    expect(stats?.unclassified).toEqual(["23% increased Physical Damage"]);
  });

  it("adds a rune line and an explicit line of the same type; ignores Bonded lines", () => {
    const stats = weaponStats(
      item({
        explicits: mods("Adds 1 to 13 Lightning Damage"),
        runes: [line("Adds 1 to 10 Lightning Damage"), line("Bonded: Adds 1 to 10 Fire Damage")],
        enchants: [line("Adds 1 to 2 Lightning Damage")],
      }),
      skinningKnife,
      () => true,
    );
    expect(stats?.elemental).toEqual([{ type: "lightning", min: 3, max: 25 }]);
    expect(stats?.unclassified).toEqual([]);
  });

  it("reads lines with [Tag|Label] markup", () => {
    const stats = weaponStats(
      item({ explicits: mods("Adds 1 to 2 [Fire] Damage", "10% increased [Attack|Attack] Speed") }),
      skinningKnife,
      () => true,
    );
    expect(stats?.elemental).toEqual([{ type: "fire", min: 1, max: 2 }]);
    expect(stats?.attacksPerSecond).toBe(1.87); // 1.7007 x 1.1 = 1.8707
  });

  it("gives physical null for a fully converted base, and shows hidden added damage", () => {
    const converted: WeaponBase = {
      ...skinningKnife,
      baseDamageAs: { lightning: 100 },
      addedBase: { chaos: { min: 1, max: 3 } },
    };
    const stats = weaponStats(item(), converted, daggerLocal);
    expect(stats?.physical).toBeNull();
    expect(stats?.elemental).toEqual([{ type: "lightning", min: 8, max: 21 }]);
    expect(stats?.chaos).toEqual({ min: 1, max: 3 });
  });

  it.each([
    ["attack time 0", { attackTime: 0 }],
    ["negative attack time", { attackTime: -5 }],
    ["NaN damage", { physicalMin: Number.NaN }],
    ["infinite crit", { criticalHitChance: Number.POSITIVE_INFINITY }],
    ["min above max", { physicalMin: 30 }],
    ["bad hidden percent", { baseDamageAs: { cold: Number.NaN } }],
    ["bad hidden range", { addedBase: { fire: { min: 5, max: 2 } } }],
    ["negative hidden percent", { baseDamageAs: { cold: -10 } }],
    ["hidden percents above 100", { baseDamageAs: { cold: 60, fire: 50 } }],
    ["negative physical min", { physicalMin: -1 }],
    ["negative physical max", { physicalMin: -5, physicalMax: -1 }],
    ["negative crit", { criticalHitChance: -100 }],
    ["negative hidden added damage", { addedBase: { fire: { min: -3, max: 2 } } }],
  ])("returns null for an unusable base: %s", (_name, change) => {
    expect(weaponStats(item(), { ...skinningKnife, ...change }, daggerLocal)).toBeNull();
  });

  it("adds quality to local increased physical (PoB2 convention; unconfirmed in game)", () => {
    // No fixture has quality. (8 + 0) x 1.43 = 11.44 -> 11; 21 x 1.43 = 30.03 -> 30.
    const stats = weaponStats(
      item({ quality: 20, explicits: mods("23% increased Physical Damage") }),
      skinningKnife,
      daggerLocal,
    );
    expect(stats?.physical).toEqual({ min: 11, max: 30 });
  });

  it("does not change its input, and gives the same output for the same input", () => {
    const deepFreeze = <T>(value: T): T => {
      if (typeof value === "object" && value !== null) {
        Object.values(value).forEach(deepFreeze);
        Object.freeze(value);
      }
      return value;
    };
    const frozenItem = deepFreeze(parseItem(carrionCopy));
    const frozenBase = deepFreeze(base("Crone Knife"));
    const first = weaponStats(frozenItem, frozenBase, daggerLocal);
    expect(weaponStats(frozenItem, frozenBase, daggerLocal)).toEqual(first);
    expect(first).toMatchObject(CARRION);
  });
});

describe("weaponStats: unverified (converted base with local increased physical)", () => {
  const crone: WeaponBase = { ...skinningKnife, baseDamageAs: { cold: 25 } };

  it("is false for the golden items (Carrion Stinger has no local % physical)", () => {
    expect(weaponStats(parseItem(carrionCopy), base("Crone Knife"), daggerLocal)?.unverified).toBe(
      false,
    );
    expect(
      weaponStats(parseItem(victoryCopy), base("Skinning Knife"), daggerLocal)?.unverified,
    ).toBe(false);
  });

  it("is true on a converted base with local % increased physical", () => {
    const stats = weaponStats(
      item({ explicits: mods("23% increased Physical Damage") }),
      crone,
      daggerLocal,
    );
    expect(stats?.unverified).toBe(true);
  });

  it("is true on a converted base with quality only", () => {
    expect(weaponStats(item({ quality: 10 }), crone, daggerLocal)?.unverified).toBe(true);
  });

  it("is false on a converted base with only added damage", () => {
    const stats = weaponStats(
      item({ explicits: mods("Adds 1 to 2 Physical Damage") }),
      crone,
      () => true,
    );
    expect(stats?.unverified).toBe(false);
  });

  it("is false on an unconverted base with increased physical and quality", () => {
    const stats = weaponStats(
      item({ quality: 20, explicits: mods("23% increased Physical Damage") }),
      skinningKnife,
      daggerLocal,
    );
    expect(stats?.unverified).toBe(false);
  });

  it("is false when the % physical line was not called local", () => {
    const stats = weaponStats(
      item({ explicits: mods("23% increased Physical Damage") }),
      crone,
      () => false,
    );
    expect(stats?.unverified).toBe(false);
  });
});

describe("weaponStats: unsupported lines", () => {
  it.each([
    "15% increased Explicit Elemental Damage Modifier magnitudes",
    "10% reduced Physical Damage",
    "5% reduced Attack Speed",
    "20% reduced Critical Hit Chance",
    "10% reduced [Attack|Attack] Speed",
  ])("reports a local %s as unsupported and changes nothing", (text) => {
    const stats = weaponStats(item({ explicits: mods(text) }), skinningKnife, () => true);
    expect(stats?.unsupported).toEqual([text]);
    expect(stats?.unclassified).toEqual([]);
    expect(stats).toMatchObject({
      physical: { min: 8, max: 21 },
      attacksPerSecond: 1.7,
      criticalHitChance: 14,
    });
  });

  it("does not report a line the classifier calls global", () => {
    const stats = weaponStats(
      item({ explicits: mods("5% reduced Attack Speed") }),
      skinningKnife,
      () => false,
    );
    expect(stats?.unsupported).toEqual([]);
    expect(stats?.unclassified).toEqual([]);
  });

  it.each([
    ["Adds 1 to (13-19) Lightning Damage"],
    ["(20-24)% increased Physical Damage"],
    ["5(3-5)% increased Attack Speed"],
    ["Adds 2(1-3) to 4 Fire Damage"],
  ])("reports a line with a roll range as unsupported, not applied: %s", (text) => {
    const stats = weaponStats(item({ explicits: mods(text) }), skinningKnife, () => true);
    expect(stats?.unsupported).toEqual([text]);
    expect(stats).toMatchObject({
      physical: { min: 8, max: 21 },
      elemental: [],
      attacksPerSecond: 1.7,
    });
  });

  it("still lists a roll-range line the classifier rejects as unclassified", () => {
    const text = "(20-24)% increased Physical Damage";
    const stats = weaponStats(item({ explicits: mods(text) }), skinningKnife, () => false);
    expect(stats?.unclassified).toEqual([text]);
    expect(stats?.unsupported).toEqual([]);
  });

  it("ignores a roll range on a line that is not a weapon-stat line", () => {
    const stats = weaponStats(
      item({ explicits: mods("Gain (8-12) Life per enemy killed") }),
      skinningKnife,
      () => true,
    );
    expect(stats?.unsupported).toEqual([]);
  });
});

describe("weaponStats: damage per second, from the shown values", () => {
  it("Victory Impaler: 18 physical and 18 elemental average, at 1.84", () => {
    const dps = weaponStats(parseItem(victoryCopy), base("Skinning Knife"), daggerLocal)?.dps;
    // Physical (10 + 26) / 2 = 18. Elemental (5 + 6) / 2 + (2 + 23) / 2 = 5.5 + 12.5 = 18.
    expect(dps?.physical).toBeCloseTo(18 * 1.84);
    expect(dps?.elemental).toBeCloseTo(18 * 1.84);
    expect(dps?.chaos).toBe(0);
    expect(dps?.total).toBeCloseTo(36 * 1.84);
  });

  it("Carrion Stinger: 18 physical and 18.5 elemental average, at 1.80", () => {
    const dps = weaponStats(parseItem(carrionCopy), base("Crone Knife"), daggerLocal)?.dps;
    // Physical (11 + 25) / 2 = 18. Elemental (12 + 21) / 2 + (1 + 3) / 2 = 16.5 + 2 = 18.5.
    expect(dps?.physical).toBeCloseTo(18 * 1.8);
    expect(dps?.elemental).toBeCloseTo(18.5 * 1.8);
    expect(dps?.total).toBeCloseTo(36.5 * 1.8);
  });

  it("counts chaos in its own field and in the total", () => {
    const dps = weaponStats(
      item({ explicits: mods("Adds 2 to 4 Chaos Damage") }),
      skinningKnife,
      () => true, // the data has no local chaos mod yet
    )?.dps;
    expect(dps?.chaos).toBeCloseTo(3 * 1.7);
    expect(dps?.total).toBeCloseTo((14.5 + 3) * 1.7);
  });
});
