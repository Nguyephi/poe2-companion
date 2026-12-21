import { weaponLines, type WeaponLinesInput } from "@/lib/weapon-lines";

/**
 * Limits far above any real item. The body comes from the browser and every line goes through
 * pattern matching, so none of it is accepted without a bound.
 */
const MAX_BODY = 100_000;
const MAX_TEXT = 300;
const MAX_NAME = 100;
const MAX_MODS = 30;
const MAX_LINES = 10;
const RARITIES = new Set(["Normal", "Magic", "Rare", "Unique", "Currency", "Gem"]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isLine = (value: unknown): value is { text: string } =>
  isRecord(value) && typeof value.text === "string" && value.text.length <= MAX_TEXT;
const isLines = (value: unknown, max: number): value is { text: string }[] =>
  Array.isArray(value) && value.length <= max && value.every(isLine);
const isMods = (value: unknown): value is { lines: { text: string }[] }[] =>
  Array.isArray(value) &&
  value.length <= MAX_MODS &&
  value.every((mod) => isRecord(mod) && isLines(mod.lines, MAX_LINES));
const isName = (value: unknown): value is string | null =>
  value === null || (typeof value === "string" && value.length <= MAX_NAME);

/** Reads only the fields the calculation uses, and checks each. Null when any is wrong. */
function readInput(body: unknown): WeaponLinesInput | null {
  if (!isRecord(body)) return null;
  const { rarity, baseType, quality, implicits, explicits, runes, enchants, unidentified } = body;
  if (rarity !== null && !(typeof rarity === "string" && RARITIES.has(rarity))) return null;
  if (!isName(baseType)) return null;
  if (
    quality !== null &&
    !(Number.isInteger(quality) && (quality as number) >= 0 && (quality as number) <= 100)
  ) {
    return null;
  }
  if (!isMods(implicits) || !isMods(explicits)) return null;
  if (!isLines(runes, MAX_MODS) || !isLines(enchants, MAX_MODS)) return null;
  if (typeof unidentified !== "boolean") return null;
  return {
    rarity: rarity as string | null,
    baseType,
    quality: quality as number | null,
    implicits,
    explicits,
    runes,
    enchants,
    unidentified,
  };
}

/** The body as text, or null once it passes the limit: it is not read past that point. */
async function readBody(request: Request): Promise<string | null> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_BODY) return null;
  if (!request.body) return "";
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > MAX_BODY) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}

/**
 * The weapon lines (Physical Damage, ...) for an item copied from a PoB2 code, which does not
 * carry them. The browser sends the item; the game data stays on the server.
 */
export async function POST(request: Request) {
  const raw = await readBody(request);
  if (raw === null) return Response.json({ error: "Too large" }, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: "Not JSON" }, { status: 400 });
  }
  const input = readInput(body);
  if (!input) return Response.json({ error: "Not an item" }, { status: 400 });
  return Response.json(weaponLines(input));
}
