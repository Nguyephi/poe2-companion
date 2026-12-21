import { readPobBuild } from "@poe2/items";
import { describe, expect, it } from "vitest";
import { SAMPLE_XML } from "@/test/pob";
import { POST } from "./route";

const victory = readPobBuild(SAMPLE_XML).equipped.find((e) => e.slot === "Weapon 2")!.item;
const post = (body: unknown) =>
  POST(
    new Request("http://localhost/api/weapon-stats", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  );

describe("POST /api/weapon-stats", () => {
  it("answers with the class and the game's weapon lines", async () => {
    const response = await post(victory);

    expect(response.status).toBe(200);
    const body = (await response.json()) as { itemClass: string; properties: { name: string }[] };
    expect(body.itemClass).toBe("Daggers");
    expect(body.properties.map((p) => p.name)).toEqual([
      "Physical Damage",
      "Elemental Damage",
      "Critical Hit Chance",
      "Attacks per Second",
    ]);
  });

  it("accepts only the fields it reads, ignoring the rest of a parsed item", async () => {
    const response = await post({ ...victory, unparsed: ["x"], extra: { huge: "y".repeat(100) } });
    expect(response.status).toBe(200);
  });

  it.each([
    ["not JSON", "{ nope"],
    ["not an object", "5"],
    ["a missing list", JSON.stringify({ ...victory, explicits: undefined })],
    ["a line without text", JSON.stringify({ ...victory, runes: [{ text: 5 }] })],
    ["a base type that is not text", JSON.stringify({ ...victory, baseType: 5 })],
  ])("refuses %s with 400", async (_label, body) => {
    const response = await POST(
      new Request("http://localhost/api/weapon-stats", { method: "POST", body }),
    );
    expect(response.status).toBe(400);
  });

  it.each([
    ["a line far too long", { explicits: [{ lines: [{ text: "[".repeat(1000) }] }] }],
    [
      "too many mods",
      { explicits: Array.from({ length: 31 }, () => ({ lines: [{ text: "x" }] })) },
    ],
    [
      "too many lines in a mod",
      { explicits: [{ lines: Array.from({ length: 11 }, () => ({ text: "x" })) }] },
    ],
    ["too many runes", { runes: Array.from({ length: 31 }, () => ({ text: "x" })) }],
    ["an unknown rarity", { rarity: "Mythic" }],
    ["a negative quality", { quality: -1 }],
    ["a huge quality", { quality: 1e6 }],
    ["a quality with decimals", { quality: 1.5 }],
    ["a very long base type", { baseType: "x".repeat(101) }],
  ])("refuses %s with 400", async (_label, change) => {
    const response = await post({ ...victory, ...change });
    expect(response.status).toBe(400);
  });

  it("refuses at once when the declared length is too large", async () => {
    const response = await POST(
      new Request("http://localhost/api/weapon-stats", {
        method: "POST",
        headers: { "content-length": "5000000" },
        body: "{}",
      }),
    );
    expect(response.status).toBe(413);
  });

  it("refuses a body that is far too large", async () => {
    const response = await POST(
      new Request("http://localhost/api/weapon-stats", {
        method: "POST",
        body: JSON.stringify({ ...victory, baseType: "x".repeat(300_000) }),
      }),
    );
    expect(response.status).toBe(413);
  });
});
