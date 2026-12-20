import { itemFingerprint, parseItem, type ParsedItem } from "@poe2/items";

const KEY = "poe2-captures";
const HISTORY = 10;

export interface Capture {
  /** From the item text. Identical-looking items share one, since the copy has no item id. */
  fingerprint: string;
  /** What the game copied. Stored, so that a reload parses it again. */
  text: string;
  item: ParsedItem;
}

export const NO_CAPTURES: readonly Capture[] = [];

function toCapture(text: unknown): Capture | null {
  if (typeof text !== "string") return null;
  const item = parseItem(text);
  return item.itemClass ? { fingerprint: itemFingerprint(text), text, item } : null;
}

function load(): readonly Capture[] {
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(stored)) return NO_CAPTURES;
    const unique = new Map<string, Capture>();
    for (const capture of stored.map(toCapture)) {
      // The first of two copies is the newest one, so it keeps its place.
      if (capture && !unique.has(capture.fingerprint)) unique.set(capture.fingerprint, capture);
    }
    return [...unique.values()].slice(0, HISTORY);
  } catch {
    return NO_CAPTURES; // Storage is blocked or holds something else.
  }
}

/**
 * The captured items: newest first, the last 10, no duplicates. Kept in memory and copied to
 * sessionStorage, so they survive a reload. Shaped for `useSyncExternalStore`.
 */
export function createCaptureStore() {
  let captures: readonly Capture[] | null = null;
  const listeners = new Set<() => void>();
  const get = () => (captures ??= load());

  return {
    get,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /** Adds an item, or moves it to the top. Returns null if the text is not an item. */
    add(text: string): Capture | null {
      const capture = toCapture(text);
      if (!capture) return null;
      const others = get().filter((c) => c.fingerprint !== capture.fingerprint);
      captures = [capture, ...others].slice(0, HISTORY);
      try {
        sessionStorage.setItem(KEY, JSON.stringify(captures.map((c) => c.text)));
      } catch {
        // Storage is blocked or full: the list then lasts until a reload.
      }
      listeners.forEach((listener) => listener());
      return capture;
    },
  };
}
