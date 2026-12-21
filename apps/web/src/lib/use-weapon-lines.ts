import type { ParsedItem } from "@poe2/items";
import { useEffect, useState } from "react";
import type { WeaponLinesResult } from "./weapon-lines";

/** What the route reads of an item. Its JSON is also the cache key. */
const bodyOf = (item: ParsedItem) =>
  JSON.stringify({
    rarity: item.rarity,
    baseType: item.baseType,
    quality: item.quality,
    implicits: item.implicits,
    explicits: item.explicits,
    runes: item.runes,
    enchants: item.enchants,
    unidentified: item.unidentified,
  });

const asked = new Map<string, Promise<WeaponLinesResult | null>>();
/** Answers kept for the life of the tab: far more than the items of one character. */
const KEEP = 50;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** An answer is used only when it has the shape we expect, so a bad reply cannot crash a render. */
function asResult(value: unknown): WeaponLinesResult | null {
  if (!isRecord(value) || !Array.isArray(value.properties)) return null;
  if (value.itemClass !== null && typeof value.itemClass !== "string") return null;
  const lines = value.properties.every(
    (line) =>
      isRecord(line) &&
      typeof line.name === "string" &&
      typeof line.value === "string" &&
      typeof line.augmented === "boolean",
  );
  return lines ? (value as unknown as WeaponLinesResult) : null;
}

/** For tests: forget every answer, so one test cannot answer for the next. */
export const forgetWeaponLines = () => asked.clear();

/** Null when the route is not there or refuses: the item then simply has no weapon lines. */
function ask(body: string): Promise<WeaponLinesResult | null> {
  const known = asked.get(body);
  if (known) return known;
  const answer = fetch("/api/weapon-stats", { method: "POST", body })
    .then((response) => (response.ok ? response.json().then(asResult) : null))
    .catch(() => null);
  asked.set(body, answer);
  if (asked.size > KEEP) asked.delete(asked.keys().next().value as string);
  // A failed answer is not kept, so the next comparison tries again.
  void answer.then((result) => result === null && asked.delete(body));
  return answer;
}

/**
 * The class and weapon lines the server works out for each item (the data it needs stays on the
 * server). One entry for each item in order, null where the answer failed; an empty list until the
 * answers are in, and always when `enabled` is false.
 */
export function useWeaponLines(
  items: ParsedItem[],
  enabled: boolean,
): (WeaponLinesResult | null)[] {
  const key = enabled ? items.map(bodyOf).join("\n") : "";
  const [answered, setAnswered] = useState<{ key: string; results: (WeaponLinesResult | null)[] }>({
    key: "",
    results: [],
  });

  useEffect(() => {
    if (!key) return;
    let current = true;
    void Promise.all(key.split("\n").map(ask)).then((results) => {
      if (current) setAnswered({ key, results });
    });
    return () => {
      current = false;
    };
  }, [key]);

  return answered.key === key ? answered.results : [];
}

/** The item with the lines added that it does not already have. */
export function withLines(item: ParsedItem, result: WeaponLinesResult | null | undefined) {
  if (!result) return item;
  const extra = result.properties.filter(
    (line) => !item.properties.some((property) => property.name === line.name),
  );
  return extra.length === 0 ? item : { ...item, properties: [...item.properties, ...extra] };
}
