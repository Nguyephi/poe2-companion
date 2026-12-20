/**
 * Saving and restoring the clipboard around a capture. Electron is passed in, so this can be
 * tested without it.
 */

export interface ClipboardEntry<Data> {
  readonly types: readonly string[];
  getType(type: string): Promise<Data>;
}

export interface ClipboardAccess<Item, Data> {
  read(): Promise<readonly ClipboardEntry<Data>[]>;
  readText(): Promise<string>;
  write(items: Item[]): Promise<void>;
  writeText(text: string): Promise<void>;
  clear(): void;
  makeItem(data: Record<string, Data>): Item;
}

/**
 * Saves every format on the clipboard and returns a function that writes them back. Returns null
 * when the clipboard holds something that could not be saved at all (copied files, for example):
 * copying an item over it would lose it for good, so the caller must not.
 *
 * A format that cannot be read next to ones that can is dropped; the readable ones come back.
 */
export async function snapshotWith<Item, Data>(
  clipboard: ClipboardAccess<Item, Data>,
): Promise<(() => Promise<void>) | null> {
  let entries: readonly ClipboardEntry<Data>[];
  let text: string;
  try {
    entries = await clipboard.read();
    text = await clipboard.readText();
  } catch {
    return null;
  }

  const items: Item[] = [];
  let listed = false;
  for (const entry of entries) {
    const data: Record<string, Data> = {};
    for (const type of entry.types) {
      listed = true;
      try {
        data[type] = await entry.getType(type);
      } catch {
        // A format that cannot be read cannot be restored.
      }
    }
    if (Object.keys(data).length > 0) items.push(clipboard.makeItem(data));
  }
  if (items.length === 0 && (listed || text !== "")) return null;

  return async () => {
    if (items.length === 0) return clipboard.clear();
    try {
      await clipboard.write(items);
    } catch {
      await clipboard.writeText(text);
    }
  };
}
