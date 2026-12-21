/**
 * Adds up the stat lines of passive nodes. Every line is read as a template with its value taken
 * out ("15% increased Strength" is "#% increased Strength" and 15), so lines of the same stat add
 * up with no hand-written table of stats. Where a line has no clear value it is kept as written and
 * counted, never summed or guessed. "Reduced" counts as negative "increased", "less" as negative
 * "more". Only the tree's own numbers are used: gear, level and skills are not included.
 */

export type StatKind = "increased" | "more" | "flat" | "other";

export type StatGroup =
  "Offence" | "Life, mana and defences" | "Resistances" | "Attributes" | "Minions" | "Other";

/** One stat line, with its value taken out. */
export interface ParsedStat {
  /** The line with its value replaced by `#`, so the same stat has the same key. */
  key: string;
  /** The values in the key, in order: one, two for a range, none if the line has no clear value. */
  values: number[];
  kind: StatKind;
}

export interface StatRow extends ParsedStat {
  group: StatGroup;
  /** The line as it reads for the summed values. */
  text: string;
}

export interface StatChange extends StatRow {
  /** How much each value changed against the other tally. */
  change: number[];
}

const NUMBER = String.raw`\d+(?:\.\d+)?`;
const RANGE = new RegExp(String.raw`^Adds (${NUMBER}) to (${NUMBER}) (.+)$`);
// The value of a line is its first number, if that number leads the line, ends in a percent sign,
// or carries a plus or minus sign. Any other number is part of the stat (a condition, a time).
const VALUE = new RegExp(
  String.raw`^(?:([+-]?)(${NUMBER})(%?)(?=\D|$)|([^\d]*?)([+-])(${NUMBER})(%?)(?=\D|$)|([^\d]*?)(${NUMBER})%)`,
);

/** Reads a line; null if it is blank. */
export function parseStatLine(line: string): ParsedStat | null {
  const text = line.trim().replace(/\s+/g, " ");
  if (!text) return null;

  const range = RANGE.exec(text);
  if (range) {
    return {
      key: `Adds # to # ${range[3]}`,
      values: [Number(range[1]), Number(range[2])],
      kind: "flat",
    };
  }

  const found = VALUE.exec(text);
  if (!found) return { key: text, values: [], kind: "other" };

  // Which alternative matched decides where the number sits.
  let sign: string;
  let digits: string;
  let start: number;
  let end: number;
  if (found[2] !== undefined) {
    sign = found[1] ?? "";
    digits = found[2];
    start = 0;
    end = found[0].length;
  } else if (found[6] !== undefined) {
    sign = found[5] ?? "";
    digits = found[6];
    start = (found[4] ?? "").length;
    end = found[0].length;
  } else {
    sign = "";
    digits = found[9] ?? "";
    start = (found[8] ?? "").length;
    end = start + digits.length;
  }
  const lead = text.slice(0, start);
  const tail = text.slice(end);
  const sentence = `${lead}${sign === "-" ? "+" : sign}#${found[2] !== undefined ? (found[3] ?? "") : found[6] !== undefined ? (found[7] ?? "") : ""}${tail}`;
  let value = Number(digits) * (sign === "-" ? -1 : 1);

  // "reduced" is "increased" and "less" is "more", with the value turned round.
  let key = sentence;
  let kind: StatKind = sign ? "flat" : "other";
  if (/^#% increased /.test(key)) kind = "increased";
  else if (/^#% reduced /.test(key)) {
    key = key.replace("% reduced ", "% increased ");
    kind = "increased";
    value = -value;
  } else if (/^#% more /.test(key)) kind = "more";
  else if (/^#% less /.test(key)) {
    key = key.replace("% less ", "% more ");
    kind = "more";
    value = -value;
  } else if (/^\+# to /.test(key)) kind = "flat";
  return { key, values: [value], kind };
}

const GROUPS: [StatGroup, RegExp][] = [
  ["Minions", /\bminions?\b|\bcompanions?\b|\btotems?\b/i],
  ["Resistances", /resistance/i],
  ["Attributes", /\b(strength|dexterity|intelligence|attributes?)\b/i],
  [
    "Life, mana and defences",
    /\b(life|mana|energy shield|armour|evasion|deflection|block|ailment threshold|stun threshold|recoup|regenerat|recovery|leech|flask|charm)/i,
  ],
  [
    "Offence",
    /\b(damage|attack|cast|speed|critical|accuracy|penetrat|area of effect|projectile|skill|spell|duration|magnitude|buildup|ignite|shock|freeze|poison|bleed)/i,
  ],
];
export const groupOf = (key: string): StatGroup =>
  GROUPS.find(([, pattern]) => pattern.test(key))?.[0] ?? "Other";

const GROUP_ORDER: StatGroup[] = [
  "Offence",
  "Life, mana and defences",
  "Resistances",
  "Attributes",
  "Minions",
  "Other",
];

const shown = (n: number) => String(Math.round(n * 100) / 100);

/** The line for a key and summed values. Negative "increased" reads "reduced", and so on. */
function render(key: string, values: readonly number[], count = 1): string {
  if (values.length === 0) return count > 1 ? `${key} (×${count})` : key;
  let k = key;
  let list = [...values];
  if (/^#% increased /.test(k) && (list[0] ?? 0) < 0) {
    k = k.replace("% increased ", "% reduced ");
    list = [-(list[0] ?? 0)];
  } else if (/^#% more /.test(k) && (list[0] ?? 0) < 0) {
    k = k.replace("% more ", "% less ");
    list = [-(list[0] ?? 0)];
  }
  let at = 0;
  const out = k.replace(/\+?#/g, (token) => {
    const n = list[at++] ?? 0;
    return token.startsWith("+") ? `${n < 0 ? "-" : "+"}${shown(Math.abs(n))}` : shown(n);
  });
  return /to any Attribute$/.test(out) ? `${out} (your choice)` : out;
}

function rowOf(key: string, parsed: ParsedStat, values: number[], count: number): StatRow {
  return {
    key,
    values,
    kind: parsed.kind,
    group: groupOf(key),
    text: render(key, values, count),
  };
}

const byGroupThenText = (a: StatRow, b: StatRow) =>
  GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group) ||
  (a.text < b.text ? -1 : a.text > b.text ? 1 : 0);

/** The sum of all the lines, by stat. Rows that add up to nothing are left out. */
export function tally(lines: Iterable<string>): StatRow[] {
  const sums = new Map<string, { parsed: ParsedStat; values: number[]; count: number }>();
  for (const line of lines) {
    const parsed = parseStatLine(line);
    if (!parsed) continue;
    const row = sums.get(parsed.key);
    if (!row) sums.set(parsed.key, { parsed, values: [...parsed.values], count: 1 });
    else {
      row.count++;
      row.values = row.values.map((n, at) => n + (parsed.values[at] ?? 0));
    }
  }
  return [...sums.entries()]
    .filter(([, { values }]) => values.length === 0 || values.some((n) => n !== 0))
    .map(([key, { parsed, values, count }]) => rowOf(key, parsed, values, count))
    .sort(byGroupThenText);
}

/** The rows that differ between two tallies, with how much each changed. */
export function compareTallies(
  after: readonly StatRow[],
  before: readonly StatRow[],
): StatChange[] {
  const was = new Map(before.map((row) => [row.key, row]));
  const now = new Map(after.map((row) => [row.key, row]));
  const changes: StatChange[] = [];
  for (const key of new Set([...now.keys(), ...was.keys()])) {
    const a = now.get(key);
    const b = was.get(key);
    const base = a ?? b;
    if (!base) continue;
    const length = Math.max(a?.values.length ?? 0, b?.values.length ?? 0);
    const values = Array.from({ length }, (_, at) => a?.values[at] ?? 0);
    const change = values.map((n, at) => n - (b?.values[at] ?? 0));
    if (length === 0 ? (a?.text ?? "") === (b?.text ?? "") : change.every((n) => n === 0)) continue;
    changes.push({
      ...rowOf(key, base, values, 1),
      text: a ? a.text : render(key, values),
      change,
    });
  }
  return changes.sort(byGroupThenText);
}
