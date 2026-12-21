"use client";

import { createContext, useContext, useMemo, useState, useSyncExternalStore } from "react";
import { createCharacterStore, type Character, type SyncedBuild } from "@/lib/character-store";

interface CharacterState {
  character: Character | null;
  /** Rejects with a message for the user. */
  importCode(code: string): Promise<void>;
  /** Takes a build the desktop helper read from PoB2. */
  importBuild(build: SyncedBuild): void;
  remove(): void;
}

const CharacterContext = createContext<CharacterState | null>(null);

/** Holds the imported character for every page. */
export function CharacterProvider({ children }: { children: React.ReactNode }) {
  const [store] = useState(createCharacterStore);
  // Empty while prerendering: the server has nothing stored.
  const character = useSyncExternalStore(store.subscribe, store.get, () => null);
  const state = useMemo(
    () => ({
      character,
      importCode: store.import,
      importBuild: store.importBuild,
      remove: store.remove,
    }),
    [character, store],
  );

  return <CharacterContext value={state}>{children}</CharacterContext>;
}

export function useCharacter(): CharacterState {
  const state = useContext(CharacterContext);
  if (!state) throw new Error("useCharacter needs a CharacterProvider");
  return state;
}
