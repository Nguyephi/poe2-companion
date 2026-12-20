import { decodePobCode, readPobBuild, type PobBuild } from "@poe2/items";

const KEY = "poe2-character";
const NO_GEAR =
  "This code has no gear. In PoB2, import your character first, then generate the code again.";
const BAD_CODE =
  "That is not a PoB2 code. In PoB2, open Import/Export Build, choose Generate, and paste the whole code here.";

export interface Character {
  build: PobBuild;
  /** ISO date and time. */
  importedAt: string;
}

/** The stored form is the decoded XML, parsed again on load. The pasted code is never kept. */
function load(): Character | null {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "null") as {
      xml?: unknown;
      importedAt?: unknown;
    } | null;
    if (typeof stored?.xml !== "string" || typeof stored.importedAt !== "string") return null;
    if (Number.isNaN(Date.parse(stored.importedAt))) return null;
    return { build: readPobBuild(stored.xml), importedAt: stored.importedAt };
  } catch {
    return null; // Storage is blocked or holds something else.
  }
}

/** Decodes in the browser. The thrown messages are for the user and never repeat the code. */
async function read(code: string) {
  if (!code.trim()) throw new Error("Paste a PoB2 code first.");
  let xml: string;
  let build: PobBuild;
  try {
    xml = await decodePobCode(code);
    build = readPobBuild(xml);
  } catch {
    throw new Error(BAD_CODE);
  }
  if ((build.level ?? 1) <= 1 && build.equipped.length === 0) throw new Error(NO_GEAR);
  return { xml, build };
}

/**
 * The imported character: kept in memory and copied to localStorage, so it is there on the next
 * visit. Shaped for `useSyncExternalStore`.
 */
export function createCharacterStore() {
  let character: Character | null | undefined;
  const listeners = new Set<() => void>();
  const set = (next: Character | null) => {
    character = next;
    listeners.forEach((listener) => listener());
  };

  return {
    get: () => (character === undefined ? (character = load()) : character),
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    async import(code: string) {
      const { xml, build } = await read(code);
      const importedAt = new Date().toISOString();
      try {
        localStorage.setItem(KEY, JSON.stringify({ xml, importedAt }));
      } catch {
        // Storage is blocked or full: the character then lasts until a reload.
      }
      set({ build, importedAt });
    },
    remove() {
      try {
        localStorage.removeItem(KEY);
      } catch {
        // Storage is blocked: there is nothing stored to remove.
      }
      set(null);
    },
  };
}
