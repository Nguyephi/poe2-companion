import { clipboard, ClipboardItem } from "electron";

/** Saves every format on the clipboard and returns a function that writes them back. */
export async function snapshotClipboard(): Promise<() => Promise<void>> {
  const items: ClipboardItem[] = [];
  for (const item of await clipboard.read()) {
    const data: ConstructorParameters<typeof ClipboardItem>[0] = {};
    for (const type of item.types) {
      try {
        data[type] = await item.getType(type);
      } catch {
        // A format that cannot be read cannot be restored.
      }
    }
    if (Object.keys(data).length > 0) items.push(new ClipboardItem(data));
  }
  const text = await clipboard.readText();

  return async () => {
    if (items.length === 0) return clipboard.clear();
    try {
      await clipboard.write(items);
    } catch {
      await clipboard.writeText(text);
    }
  };
}
