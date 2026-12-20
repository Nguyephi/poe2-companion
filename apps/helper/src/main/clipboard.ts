import { clipboard, ClipboardItem } from "electron";
import { snapshotWith } from "./clipboard-snapshot";

/** Saves the system clipboard. See `snapshotWith`. */
export const snapshotClipboard = () =>
  snapshotWith<ClipboardItem, Blob | Electron.ClipboardBookmark>({
    read: () => clipboard.read(),
    readText: () => clipboard.readText(),
    write: (items) => clipboard.write(items),
    writeText: (text) => clipboard.writeText(text),
    clear: () => clipboard.clear(),
    makeItem: (data) => new ClipboardItem(data),
  });
