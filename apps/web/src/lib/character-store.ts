import { decodePobCode, readPobBuild, type PobBuild } from "@poe2/items";

const KEY = "poe2-character";
const NO_GEAR =
  "This code has no gear. In PoB2, import your character first, then generate the code again.";
const BAD_CODE =
  "That is not a PoB2 code. In PoB2, open Import/Export Build, choose Generate, and paste the whole code here.";

/** Where a character came from: a pasted code, or a build the desktop helper read from PoB2. */
export type CharacterSource =
  { kind: "code" } | { kind: "pob2-sync"; name: string; savedAt: string };

export interface Character {
  build: PobBuild;
  /** ISO date and time. */
  importedAt: string;
  source: CharacterSource;
}

/** A build as the helper sends it. */
export interface SyncedBuild {
  name: string;
  savedAt: string;
  xml: string;
}

/** The last synced build, remembered so one the user removed is not brought back on a reload. */
const SEEN_KEY = "poe2-synced-build";
const syncId = (name: string, savedAt: string) => `${name}\n${savedAt}`;

/** The stored form is the decoded XML, parsed again on load. The pasted code is never kept. */
function load(): Character | null {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "null") as {
      xml?: unknown;
      importedAt?: unknown;
      source?: unknown;
    } | null;
    if (typeof stored?.xml !== "string" || typeof stored.importedAt !== "string") return null;
    if (Number.isNaN(Date.parse(stored.importedAt))) return null;
    const source = stored.source as { kind?: unknown; name?: unknown; savedAt?: unknown } | null;
    const synced =
      source?.kind === "pob2-sync" &&
      typeof source.name === "string" &&
      typeof source.savedAt === "string"
        ? ({ kind: "pob2-sync", name: source.name, savedAt: source.savedAt } as const)
        : null;
    return {
      build: readPobBuild(stored.xml),
      importedAt: stored.importedAt,
      source: synced ?? { kind: "code" },
    };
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

/** Returns false when storage refused it; the older stored character is then dropped, not kept. */
function save(xml: string, importedAt: string, source: CharacterSource): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify({ xml, importedAt, source }));
    return true;
  } catch {
    // Storage is blocked or full: the character then lasts until a reload.
    try {
      localStorage.removeItem(KEY);
    } catch {
      // Blocked too.
    }
    return false;
  }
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
      const source = { kind: "code" } as const;
      save(xml, importedAt, source);
      set({ build, importedAt, source });
    },
    /**
     * Takes a build the helper read from PoB2. Returns false when it was ignored: one the user
     * already had and removed, or one that is not a character.
     */
    importBuild({ name, savedAt, xml }: SyncedBuild) {
      let seen: string | null = null;
      try {
        seen = localStorage.getItem(SEEN_KEY);
      } catch {
        // Storage is blocked: nothing is remembered.
      }
      if (seen === syncId(name, savedAt)) return false;
      let build: PobBuild;
      try {
        build = readPobBuild(xml);
      } catch {
        return false;
      }
      if ((build.level ?? 1) <= 1 && build.equipped.length === 0) return false;
      const importedAt = new Date().toISOString();
      const source = { kind: "pob2-sync", name, savedAt } as const;
      // Remembered only once stored, so a build that did not fit is tried again next time.
      if (save(xml, importedAt, source)) {
        try {
          localStorage.setItem(SEEN_KEY, syncId(name, savedAt));
        } catch {
          // Storage is blocked.
        }
      }
      set({ build, importedAt, source });
      return true;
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
