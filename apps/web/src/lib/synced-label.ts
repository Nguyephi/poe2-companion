import type { CharacterSource } from "./character-store";

/** The line that says where a character came from, shared by Home and the gear page. */
export function sourceLabel(source: CharacterSource, importedAt: string): string {
  return source.kind === "pob2-sync"
    ? `Synced from PoB2: ${source.name}, saved ${new Date(source.savedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}`
    : `Imported on ${new Date(importedAt).toLocaleDateString(undefined, { dateStyle: "long" })}`;
}
