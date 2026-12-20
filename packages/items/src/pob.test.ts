import { describe, expect, it } from "vitest";
import painVeilCopy from "../fixtures/rare-helmet-pain-veil-ctrl-alt-c.txt?raw";
import code from "../fixtures/pob2-code-shadow-assassin-lvl25.txt?raw";
import { parseItem, type ParsedItem } from "./index";
import { applyRange, decodePobCode, readPobBuild, readPobItem } from "./pob";

const xml = await decodePobCode(code);
const build = readPobBuild(xml);
function equipped(slot: string): ParsedItem {
  const found = build.equipped.find((e) => e.slot === slot);
  if (!found) throw new Error(`Nothing equipped in ${slot}`);
  return found.item;
}

/** Each explicit line with its prefix or suffix, in a stable order. */
const explicitLines = (item: ParsedItem) =>
  item.explicits
    .flatMap((mod) => mod.lines.map((line) => ({ type: mod.type, ...line })))
    .sort((a, b) => a.text.localeCompare(b.text));

async function encode(text: string): Promise<string> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("deflate"));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

describe("decodePobCode", () => {
  it("decodes a real PoB2 code (base64url of zlib-compressed XML)", () => {
    // Not toMatch: a failure would print the code.
    expect(/[-_]/.test(code)).toBe(true);
    expect(xml).toMatch(/^<\?xml/);
    expect(xml).toContain("<PathOfBuilding2>");
  });

  it("round-trips, ignoring whitespace and line breaks in the code", async () => {
    const encoded = await encode("<PathOfBuilding2>é</PathOfBuilding2>");
    const wrapped = ` ${encoded.slice(0, 10)}\n${encoded.slice(10)}\r\n`;

    await expect(decodePobCode(wrapped)).resolves.toBe("<PathOfBuilding2>é</PathOfBuilding2>");
  });

  it.each(["", "not a code!", "AAAAAAAA", code.slice(0, 200)])(
    "rejects something that is not a code, without repeating it",
    async (input) => {
      await expect(decodePobCode(input)).rejects.toThrow(/^This is not a Path of Building code\.$/);
    },
  );

  it("rejects valid compressed data that is not a PoB build", async () => {
    await expect(decodePobCode(await encode("<html></html>"))).rejects.toThrow(
      /^This is not a Path of Building code\.$/,
    );
  });

  it("refuses a code that expands to more than 5 MB", async () => {
    const huge = await encode(`<PathOfBuilding2>${"x".repeat(6_000_000)}</PathOfBuilding2>`);

    await expect(decodePobCode(huge)).rejects.toThrow("too large");
  });
});

describe("readPobBuild: the sample level 25 Shadow", () => {
  it("reads class, ascendancy, level and league", () => {
    expect(build).toMatchObject({
      className: "Shadow",
      ascendancy: "Assassin",
      level: 25,
      league: "Conquerors of Wraeclast",
    });
  });

  it("reads the main skill from the main socket group", () => {
    expect(build.mainSkill).toBe("Pestilent Volley");
    expect(readPobBuild("<PathOfBuilding2/>").mainSkill).toBeNull();
  });

  it("reads the allocated passive node ids of the active tree", () => {
    const listed = (/nodes="([\d,]+)"/.exec(xml)?.[1] ?? "").split(",").map(Number);

    expect(build.passiveNodeIds).toEqual(listed);
    expect(build.passiveNodeIds[0]).toBe(5162);
  });

  it("reads the skill groups of the active skill set, with supports marked", () => {
    expect(build.skillGroups).toHaveLength(10);
    expect(build.skillGroups[0]).toMatchObject({ slot: "Weapon 1", enabled: true });
    const volley = build.skillGroups.find((g) => g.gems[0]?.name === "Pestilent Volley");
    expect(volley?.gems.map((g) => [g.name, g.level, g.support])).toEqual([
      ["Pestilent Volley", 6, false],
      ["Profanity", 1, true],
      ["Short Fuse I", 1, true],
    ]);
  });

  it("returns the 13 equipped items of the active set, skipping swaps, empty slots and jewels", () => {
    expect(build.equipped.map((e) => [e.slot, e.item.name ?? e.item.baseType])).toEqual([
      ["Weapon 1", "Carrion Stinger"],
      ["Weapon 2", "Victory Impaler"],
      ["Helmet", "Pain Veil"],
      ["Body Armour", "Corruption Shell"],
      ["Gloves", "Cataclysm Hand"],
      ["Boots", "Apocalypse Spur"],
      ["Amulet", "Oblivion Gorget"],
      ["Ring 1", "Golem Knot"],
      ["Ring 2", "Corpse Turn"],
      ["Belt", "Affecting Long Belt of the Cloud"],
      ["Charm 1", "Ngamahu's Chosen"],
      ["Flask 1", "Grand Life Flask of the Medic"],
      ["Flask 2", "Dense Giant Mana Flask of the Medic"],
    ]);
  });

  it("converts every equipped item fully: no unread lines, no tiers invented", () => {
    for (const { slot, item } of build.equipped) {
      expect({ slot, unparsed: item.unparsed }).toEqual({ slot, unparsed: [] });
      expect(item.rarity, slot).toMatch(/^(Normal|Magic|Rare|Unique)$/);
      expect(item.itemLevel, slot).toBeGreaterThan(0);
      for (const mod of [...item.implicits, ...item.explicits]) {
        expect(mod.tier).toBeNull();
        expect(mod.name).toBeNull();
      }
    }
  });
});

describe("readPobBuild: other layouts", () => {
  const synthetic = `<PathOfBuilding2>
<Build className="Witch" ascendClassName="None" level="3"/>
<Tree activeSpec="2"><Spec nodes="1,2"/><Spec nodes="3,4"/></Tree>
<Skills activeSkillSet="2">
  <SkillSet id="1"><Skill><Gem nameSpec="Wrong"/></Skill></SkillSet>
  <SkillSet id="2"><Skill enabled="false"><Gem nameSpec="Right"/></Skill></SkillSet>
</Skills>
<Items activeItemSet="2">
  <Item id="1">Rarity: NORMAL
Iron Ring</Item>
  <Item id="2">Rarity: NORMAL
Gold Ring</Item>
  <ItemSet id="1"><Slot name="Ring 1" itemId="1"/></ItemSet>
  <ItemSet id="2"><Slot name="Ring 1" itemId="2"/></ItemSet>
</Items>
</PathOfBuilding2>`;

  it("picks the active tree, skill set and item set", () => {
    const result = readPobBuild(synthetic);

    expect(result).toMatchObject({ className: "Witch", ascendancy: null, league: null });
    expect(result.passiveNodeIds).toEqual([3, 4]);
    expect(result.skillGroups).toEqual([
      expect.objectContaining({
        enabled: false,
        gems: [expect.objectContaining({ name: "Right" })],
      }),
    ]);
    expect(result.equipped.map((e) => e.item.baseType)).toEqual(["Gold Ring"]);
  });

  it("reads the older layout with skills and slots straight under their parents", () => {
    const result = readPobBuild(`<PathOfBuilding2>
<Skills><Skill><Gem nameSpec="Spark"/></Skill></Skills>
<Items><Item id="1">Rarity: NORMAL
Iron Ring</Item><Slot name="Ring 1" itemId="1"/></Items>
</PathOfBuilding2>`);

    expect(result.skillGroups[0]?.gems[0]?.name).toBe("Spark");
    expect(result.equipped).toHaveLength(1);
  });

  it("rejects a Path of Exile 1 build and other XML", () => {
    expect(() => readPobBuild("<PathOfBuilding/>")).toThrow("Path of Exile 1");
    expect(() => readPobBuild("<Other/>")).toThrow("not a Path of Building build");
  });
});

describe("readPobItem: golden test against the in-game copy of Pain Veil", () => {
  const fromGame = parseItem(painVeilCopy);
  const fromPob = equipped("Helmet");

  it("has the same name, base type, item level and level requirement", () => {
    expect(fromPob).toMatchObject({
      rarity: fromGame.rarity,
      name: fromGame.name,
      baseType: fromGame.baseType,
      itemLevel: fromGame.itemLevel,
    });
    expect(fromPob.requirements?.level).toBe(fromGame.requirements?.level);
  });

  it("leaves attribute requirements unknown: they come from base item data, not the code", () => {
    expect(fromGame.requirements).toMatchObject({ str: 11, dex: 11 });
    expect(fromPob.requirements).toEqual({ level: 17, str: null, dex: null, int: null });
  });

  it("has the same modifier values, ranges and prefix or suffix", () => {
    expect(explicitLines(fromPob)).toEqual(explicitLines(fromGame));
  });
});

describe("readPobItem: other parts of the sample", () => {
  it("keeps runes, the fractured flag and implicits apart", () => {
    const carrion = equipped("Weapon 1");
    expect(carrion.runes.map((r) => r.text)).toEqual([
      "Adds 7 to 11 Fire Damage",
      "Bonded: 30% increased Ignite Magnitude",
    ]);
    expect(carrion.fractured).toBe(true);
    expect(carrion.sockets).toEqual(["S"]);
    expect(carrion.explicits[0]).toMatchObject({ type: "prefix", flags: ["fractured"] });

    const victory = equipped("Weapon 2");
    expect(victory.implicits.map((m) => [m.type, m.lines[0]?.text])).toEqual([
      ["implicit", "Gain 10 Life per enemy killed"],
    ]);
  });

  it("reads a unique's implicit and unique modifiers", () => {
    const charm = equipped("Charm 1");

    expect(charm.implicits[0]?.lines[0]?.text).toBe("Used when you take Fire damage from a Hit");
    expect(charm.explicits.map((m) => [m.type, m.lines[0]?.text])).toEqual([
      ["unique", "36% increased maximum Charges"],
      ["unique", "Grants up to your maximum Rage on use"],
    ]);
  });

  it("shows evasion and energy shield as the game names them", () => {
    expect(equipped("Boots").properties).toEqual([
      { name: "Evasion Rating", value: "41", augmented: false },
      { name: "Energy Shield", value: "18", augmented: false },
    ]);
  });

  it("matches the in-game text of the two daggers' modifiers", async () => {
    const copies = {
      "Weapon 1": (await import("../fixtures/rare-dagger-carrion-stinger-ctrl-alt-c.txt?raw"))
        .default,
      "Weapon 2": (await import("../fixtures/rare-dagger-victory-impaler-ctrl-alt-c.txt?raw"))
        .default,
    };
    for (const [slot, copy] of Object.entries(copies)) {
      const texts = (item: ParsedItem) => explicitLines(item).map((l) => l.text);
      expect(texts(equipped(slot)), slot).toEqual(texts(parseItem(copy)));
    }
  });

  it("counts every line after Implicits, even unread ones, as an implicit", () => {
    const item = readPobItem(`Rarity: UNIQUE
Odd Charm
Ruby Charm
Implicits: 3
{variant:1}Used when hit
{enchant}{range:1}(10-20)% increased Charges
{range:0.5}+(1-3) to Strength
+(5-6) to Dexterity`);

    expect(item.unparsed).toEqual(["{variant:1}Used when hit"]);
    expect(item.enchants.map((e) => e.text)).toEqual(["20% increased Charges"]);
    expect(item.implicits.map((m) => m.lines[0]?.text)).toEqual(["+2 to Strength"]);
    expect(item.explicits.map((m) => [m.type, m.lines[0]?.text])).toEqual([
      ["unique", "+6 to Dexterity"],
    ]);
  });

  it("does not let Object.prototype names through as properties or flags", () => {
    const item = readPobItem(`Rarity: MAGIC
Odd Ring
constructor: 1
Implicits: 0
toString
hasOwnProperty`);

    expect(item.properties).toEqual([]);
    expect(item.unparsed).toEqual(["constructor: 1"]);
    // Read as ordinary modifier text, not mistaken for flag lines and dropped.
    expect(item.explicits.map((m) => m.lines[0]?.text)).toEqual(["toString", "hasOwnProperty"]);
  });

  it("keeps lines it does not know in unparsed", () => {
    const item = readPobItem(`Rarity: MAGIC
Odd Ring
Selected Variant: 2
Item Level: 3
Implicits: 0
{variant:1}{range:0.5}+(1-3) to Strength
{prefix}{range:1}+(4-6) to Dexterity
Corrupted`);

    expect(item.unparsed).toEqual([
      "Selected Variant: 2",
      "{variant:1}{range:0.5}+(1-3) to Strength",
    ]);
    expect(item.explicits.map((m) => m.lines[0]?.text)).toEqual(["+6 to Dexterity"]);
    expect(item.corrupted).toBe(true);
  });
});

describe("applyRange: a roll is a position inside its range", () => {
  it.each([
    ["+(10-19) to maximum Life", 0.222222, "+12 to maximum Life", [12, 10, 19]],
    [
      "(14-20)% increased Armour and Evasion",
      0.833333,
      "19% increased Armour and Evasion",
      [19, 14, 20],
    ],
    ["(1-2) Life Regeneration per second", 0.8, "1.8 Life Regeneration per second", [1.8, 1, 2]],
    [
      "(3.1-4) Life Regeneration per second",
      0.666667,
      "3.7 Life Regeneration per second",
      [3.7, 3.1, 4],
    ],
    ["Adds 1 to (13-19) Lightning Damage", 0, "Adds 1 to 13 Lightning Damage", [13, 13, 19]],
    ["+(13-16) to Dexterity", 1, "+16 to Dexterity", [16, 13, 16]],
  ])("%s at %d reads %s", (text, position, shown, roll) => {
    const [value, min, max] = roll as number[];
    expect(applyRange(text, position)).toEqual({ text: shown, rolls: [{ value, min, max }] });
  });

  it("keeps the sign of a negative roll", () => {
    expect(applyRange("+(-10--5)% to Cold Resistance", 0)).toEqual({
      text: "-10% to Cold Resistance",
      rolls: [{ value: -10, min: -10, max: -5 }],
    });
  });

  it("clamps a position outside 0 to 1", () => {
    expect(applyRange("+(10-20) to Strength", 1.5).text).toBe("+20 to Strength");
    expect(applyRange("+(10-20) to Strength", -1).text).toBe("+10 to Strength");
  });

  it("uses PoB's default of the middle of the range when a line has no position", () => {
    const item = readPobItem("Rarity: MAGIC\nOdd Ring\nImplicits: 0\n{prefix}+(10-20) to Strength");

    expect(item.explicits[0]?.lines[0]?.text).toBe("+15 to Strength");
  });

  it("uses one position for every range on the line", () => {
    expect(applyRange("Adds (4-6) to (8-12) Fire Damage", 0.5).text).toBe(
      "Adds 5 to 10 Fire Damage",
    );
  });
});
