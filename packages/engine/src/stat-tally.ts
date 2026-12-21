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
  /** Whether the stat is new, gone, or only changed in amount. Rows with no value need this. */
  status: "added" | "removed" | "changed";
}

const NUMBER = String.raw`\d+(?:\.\d+)?`;
const RANGE = new RegExp(String.raw`^Adds (${NUMBER}) to (${NUMBER}) (.+)$`);
const CANDIDATE = new RegExp(String.raw`([+-]?)(${NUMBER})(%?)`, "g");
// Lines that set a figure instead of adding to one: summing two of them would be wrong.
const FIXED = /\binstead of\b|^Defend with\b|\bmaximum of\b|\bis based on\b/;

/** Rounds away binary noise, so sums do not depend on the order they are added in. */
const fix = (n: number) => Math.round(n * 1e6) / 1e6;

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
  if (FIXED.test(text)) return { key: text, values: [], kind: "other" };

  // The value is the first number that carries a percent sign or a plus or minus. Any other number
  // (a time, a count of gems, "per 10 Strength") is part of the stat, and stays in the key.
  for (const found of text.matchAll(CANDIDATE)) {
    const [whole, rawSign = "", digits = "", percent = ""] = found;
    const at = found.index ?? 0;
    const before = text[at - 1];
    const after = text[at + whole.length];
    const sign =
      rawSign && (before === undefined || before === " " || before === "(") ? rawSign : "";
    const standalone =
      (before === undefined || !/[\w.]/.test(before) || sign !== "") &&
      !(after && /[\w.]/.test(after));
    const lead =
      sign === "" && rawSign !== "" ? text.slice(0, at + rawSign.length) : text.slice(0, at);
    if (!standalone || (sign === "" && percent === "")) continue;

    let value = Number(digits) * (sign === "-" ? -1 : 1);
    let key = `${lead}${sign ? "+" : ""}#${percent}${text.slice(at + whole.length)}`;
    let kind: StatKind = sign ? "flat" : "other";
    if (key.includes("#% increased ")) kind = "increased";
    else if (key.includes("#% reduced ")) {
      key = key.replace("#% reduced ", "#% increased ");
      kind = "increased";
      value = -value;
    } else if (key.includes("#% more ")) kind = "more";
    else if (key.includes("#% less ")) {
      key = key.replace("#% less ", "#% more ");
      kind = "more";
      value = -value;
    }
    return { key, values: [value], kind };
  }
  return { key: text, values: [], kind: "other" };
}

/** The words before a condition: "Spell Damage while on Low Life" is about "Spell Damage". */
const subject = (key: string) =>
  key.split(/\s(?:while|when|if|per|against|with|for|during|after)\s/)[0] ?? key;

const GROUPS: [StatGroup, RegExp][] = [
  // What you do to enemies, even when it names a resistance or an enemy.
  ["Offence", /penetrat|^enemies\b|\benemies you\b/i],
  ["Minions", /\bminions?\b|\bcompanions?\b/i],
  ["Resistances", /resistance/i],
  ["Attributes", /\b(strength|dexterity|intelligence|attributes?)\b/i],
  [
    "Life, mana and defences",
    /\b(life|mana|energy shield|armour|evasion|deflection|block|ailment threshold|stun threshold|recoup|regenerat|recovery|leech|flask|charm)/i,
  ],
  [
    "Offence",
    /\b(damage|attack|cast|speed|critical|accuracy|penetrat|area of effect|projectile|spell|duration|magnitude|buildup|ignite|shock|freeze|poison|bleed)|\bskills?\b(?! points)/i,
  ],
];
export const groupOf = (key: string): StatGroup => {
  const about = subject(key);
  return GROUPS.find(([, pattern]) => pattern.test(about))?.[0] ?? "Other";
};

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
  const first = values[0] ?? 0;
  const list = [...values];
  if (first < 0 && k.includes("#% increased ")) {
    k = k.replace("#% increased ", "#% reduced ");
    list[0] = -first;
  } else if (first < 0 && k.includes("#% more ")) {
    k = k.replace("#% more ", "#% less ");
    list[0] = -first;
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

const plain = (key: string) => key.replace(/[+#%]/g, "").trim();
const byGroupThenText = (a: StatRow, b: StatRow) =>
  GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group) ||
  plain(a.key).localeCompare(plain(b.key)) ||
  a.key.localeCompare(b.key);

/** The sum of all the lines, by stat. Rows that add up to nothing are left out. */
export function tally(lines: Iterable<string>): StatRow[] {
  const sums = new Map<string, { parsed: ParsedStat; values: number[]; count: number }>();
  for (const line of lines) {
    const parsed = parseStatLine(line);
    if (!parsed) continue;
    const row = sums.get(parsed.key);
    if (!row) sums.set(parsed.key, { parsed, values: parsed.values.map(fix), count: 1 });
    else {
      row.count++;
      row.values = row.values.map((n, at) => fix(n + (parsed.values[at] ?? 0)));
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
    const change = values.map((n, at) => fix(n - (b?.values[at] ?? 0)));
    if (length === 0 ? a?.text === b?.text : change.every((n) => n === 0)) continue;
    const status = !b ? "added" : !a ? "removed" : "changed";
    changes.push({
      ...rowOf(key, base, values, 1),
      text: a ? a.text : render(key, values),
      change,
      status,
    });
  }
  return changes.sort(byGroupThenText);
}
