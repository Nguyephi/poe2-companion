import { describe, expect, it, vi } from "vitest";
import { snapshotWith, type ClipboardAccess, type ClipboardEntry } from "./clipboard-snapshot";

type Item = Record<string, string>;

/** One clipboard entry. Types listed in `unreadable` are on the clipboard but cannot be read. */
const entry = (data: Item, unreadable: string[] = []): ClipboardEntry<string> => ({
  types: [...Object.keys(data), ...unreadable],
  getType: async (type) => {
    const value = data[type];
    if (value === undefined) throw new Error(`cannot read ${type}`);
    return value;
  },
});

function fakeClipboard(entries: ClipboardEntry<string>[], text = "") {
  return {
    read: vi.fn(async () => entries),
    readText: vi.fn(async () => text),
    write: vi.fn<(items: Item[]) => Promise<void>>(async () => undefined),
    writeText: vi.fn<(text: string) => Promise<void>>(async () => undefined),
    clear: vi.fn(),
    makeItem: (data: Item) => data,
  } satisfies ClipboardAccess<Item, string>;
}

describe("snapshotWith", () => {
  it("writes every saved format back", async () => {
    const clipboard = fakeClipboard(
      [entry({ "text/plain": "notes", "text/html": "<b>notes</b>" })],
      "notes",
    );

    const restore = await snapshotWith(clipboard);
    await restore?.();

    expect(clipboard.write).toHaveBeenCalledExactlyOnceWith([
      { "text/plain": "notes", "text/html": "<b>notes</b>" },
    ]);
    expect(clipboard.clear).not.toHaveBeenCalled();
  });

  it("clears the clipboard when it was empty", async () => {
    const clipboard = fakeClipboard([]);

    const restore = await snapshotWith(clipboard);
    await restore?.();

    expect(clipboard.clear).toHaveBeenCalledTimes(1);
  });

  it("refuses when the clipboard holds only formats it cannot read, such as copied files", async () => {
    const clipboard = fakeClipboard([entry({}, ["text/uri-list"])]);

    await expect(snapshotWith(clipboard)).resolves.toBeNull();
    expect(clipboard.clear).not.toHaveBeenCalled();
  });

  it("refuses when the clipboard has text it could not save", async () => {
    const clipboard = fakeClipboard([], "notes");

    await expect(snapshotWith(clipboard)).resolves.toBeNull();
  });

  it("refuses when the clipboard cannot be read at all", async () => {
    const clipboard = fakeClipboard([]);
    clipboard.read.mockRejectedValueOnce(new Error("locked"));

    await expect(snapshotWith(clipboard)).resolves.toBeNull();
  });

  it("keeps the readable formats when some cannot be read", async () => {
    const clipboard = fakeClipboard([entry({ "text/plain": "notes" }, ["image/x-odd"])], "notes");

    const restore = await snapshotWith(clipboard);
    await restore?.();

    expect(clipboard.write).toHaveBeenCalledExactlyOnceWith([{ "text/plain": "notes" }]);
  });

  it("falls back to the text when writing the formats fails", async () => {
    const clipboard = fakeClipboard([entry({ "text/plain": "notes" })], "notes");
    clipboard.write.mockRejectedValueOnce(new Error("busy"));

    const restore = await snapshotWith(clipboard);
    await restore?.();

    expect(clipboard.writeText).toHaveBeenCalledExactlyOnceWith("notes");
  });
});
