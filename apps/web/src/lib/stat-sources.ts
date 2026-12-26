/** Where a stat in the panel comes from: which nodes and which gear have a line of it. */
import { parseStatLine } from "@poe2/engine";
import type { ParsedItem, PobEquippedItem } from "@poe2/items";
import { gearEntries } from "./gear-lines";

/** The stat a line counts towards, as the panel's rows are keyed. */
const keyOf = (line: string) => parseStatLine(line)?.key;

function add<T>(map: Map<string, T[]>, key: string | undefined, value: T) {
  if (key === undefined) return;
  const list = map.get(key);
  if (!list) map.set(key, [value]);
  else if (!list.includes(value)) list.push(value);
}

/** The ids of the nodes that have each stat, allocated or not. */
export function nodesByStat(
  nodes: readonly { id: number; stats: readonly string[] }[],
): Map<string, number[]> {
  const found = new Map<string, number[]>();
  for (const node of nodes) for (const line of node.stats) add(found, keyOf(line), node.id);
  return found;
}

/** The equipped items that give each stat. Lines that change only the item itself do not count. */
export function gearByStat(equipped: readonly PobEquippedItem[]): Map<string, PobEquippedItem[]> {
  const found = new Map<string, PobEquippedItem[]>();
  for (const { entry, text } of gearEntries(equipped).counted) add(found, keyOf(text), entry);
  return found;
}

/** Everything an item says, and which of its lines count towards a stat. */
export function itemLines(item: ParsedItem, key: string): { text: string; gives: boolean }[] {
  const own = item.properties.map(({ name, value }) => (value ? `${name}: ${value}` : name));
  const lines = [
    ...item.enchants,
    ...item.runes,
    ...[...item.implicits, ...item.explicits].flatMap((mod) => mod.lines),
  ];
  return [
    ...own.map((text) => ({ text, gives: false })),
    ...lines.map(({ text }) => ({ text, gives: keyOf(text) === key })),
  ];
}

/** A stat that counts only at times, or has no number to add up: read less often than the rest. */
export const isSituational = (row: { key: string; values: readonly number[] }) =>
  row.values.length === 0 ||
  /\b(if|when|while|per(?! second)|for each|during|against|recently|after|every)\b/i.test(row.key);
