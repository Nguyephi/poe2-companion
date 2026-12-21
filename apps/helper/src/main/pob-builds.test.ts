import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, win32 } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { findBuildsFolder, latestBuild, nodePobFs, type PobFs } from "./pob-builds";

const DOCS = "C:\\Users\\me\\OneDrive\\Documents";
const POB = win32.join(DOCS, "Path of Building (PoE2)");
const BUILDS = win32.join(POB, "Builds");
const MB2 = 2 * 1024 * 1024;

const build = (body = "") => `<?xml version="1.0" encoding="UTF-8"?>\n<PathOfBuilding2>${body}`;

interface FakeFile {
  content: string;
  mtimeMs: number;
  /** Defaults to the content's byte length. */
  size?: number;
}
type FakeEntry = FakeFile | FakeDir | "symlink" | "other";
interface FakeDir {
  [name: string]: FakeEntry;
}

const isFile = (entry: FakeEntry): entry is FakeFile =>
  typeof entry === "object" && typeof (entry as FakeFile).content === "string";

/** An in-memory, read-only file system rooted at `root`. */
function fakeFs(root: string, tree: FakeDir) {
  const find = (path: string): FakeEntry | undefined => {
    const relative = win32.relative(root, path);
    if (relative.startsWith("..") || win32.isAbsolute(relative)) return undefined;
    let entry: FakeEntry | undefined = tree;
    for (const part of relative.split("\\").filter(Boolean)) {
      if (typeof entry !== "object" || isFile(entry)) return undefined;
      entry = entry[part];
    }
    return entry;
  };
  const fs = {
    readdir: vi.fn(async (path: string) => {
      const entry = find(path);
      if (typeof entry !== "object" || isFile(entry)) throw new Error(`ENOENT ${path}`);
      return Object.entries(entry).map(([name, child]) => ({
        name,
        isFile: () => isFile(child),
        isDirectory: () => typeof child === "object" && !isFile(child),
        isSymbolicLink: () => child === "symlink",
      }));
    }),
    stat: vi.fn(async (path: string) => {
      const entry = find(path);
      if (entry === undefined || !isFile(entry)) throw new Error(`ENOENT ${path}`);
      return {
        size: entry.size ?? Buffer.byteLength(entry.content),
        mtimeMs: entry.mtimeMs,
        isFile: () => true,
      };
    }),
    readFile: vi.fn(async (path: string, limit: number) => {
      const entry = find(path);
      if (entry === undefined || !isFile(entry)) throw new Error(`ENOENT ${path}`);
      return Buffer.from(entry.content).subarray(0, limit);
    }),
  } satisfies PobFs;
  return fs;
}

const T1 = Date.UTC(2026, 11, 1, 10, 0, 0);
const T2 = Date.UTC(2026, 11, 2, 10, 0, 0);
const T3 = Date.UTC(2026, 11, 3, 10, 0, 0);

describe("findBuildsFolder", () => {
  it("uses the helper setting first", () => {
    expect(findBuildsFolder({ documents: DOCS, override: "E:\\PoB builds" })).toBe(
      "E:\\PoB builds",
    );
  });

  it("falls back to the Builds folder under Documents (OneDrive here)", () => {
    expect(findBuildsFolder({ documents: DOCS, override: "" })).toBe(BUILDS);
  });

  it("answers at once, without touching the disk, so overlapping callers cannot race", () => {
    expect(typeof findBuildsFolder({ documents: DOCS, override: "" })).toBe("string");
  });
});

describe("nodePobFs.readFile", () => {
  it("reads no more than the limit from a real file, and all of a shorter one", async () => {
    const dir = await mkdtemp(join(tmpdir(), "pob-read-"));
    try {
      const path = join(dir, "Build.xml");
      await writeFile(path, "0123456789");

      expect((await nodePobFs.readFile(path, 4)).toString()).toBe("0123");
      expect((await nodePobFs.readFile(path, 11)).toString()).toBe("0123456789");
      await expect(nodePobFs.readFile(join(dir, "Missing.xml"), 4)).rejects.toThrow();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe("latestBuild", () => {
  it("returns the most recently saved build, with its name, time and text", async () => {
    const fs = fakeFs(BUILDS, {
      "Old.xml": { content: build("old"), mtimeMs: T1 },
      "DupeJr.xml": { content: build("new"), mtimeMs: T2 },
    });

    await expect(latestBuild(BUILDS, fs)).resolves.toEqual({
      name: "DupeJr",
      savedAt: new Date(T2).toISOString(),
      size: Buffer.byteLength(build("new")),
      xml: build("new"),
    });
  });

  it("looks into PoB's subfolders, and matches .XML in any case", async () => {
    const fs = fakeFs(BUILDS, {
      "Top.xml": { content: build(), mtimeMs: T1 },
      League: { Witch: { "Deep.XML": { content: build("deep"), mtimeMs: T2 } } },
    });

    await expect(latestBuild(BUILDS, fs)).resolves.toMatchObject({ name: "Deep" });
  });

  it("ignores files that are not .xml", async () => {
    const fs = fakeFs(BUILDS, {
      "Real.xml": { content: build(), mtimeMs: T1 },
      "Newer.build": { content: build(), mtimeMs: T3 },
      "Newer.xml.bak": { content: build(), mtimeMs: T3 },
    });

    await expect(latestBuild(BUILDS, fs)).resolves.toMatchObject({ name: "Real" });
  });

  it("skips files over 2 MB without reading them", async () => {
    const fs = fakeFs(BUILDS, {
      "Small.xml": { content: build(), mtimeMs: T1 },
      "Huge.xml": { content: build(), mtimeMs: T2, size: MB2 + 1 },
    });

    await expect(latestBuild(BUILDS, fs)).resolves.toMatchObject({ name: "Small" });
    expect(fs.readFile.mock.calls.map(([path]) => path)).not.toContain(
      win32.join(BUILDS, "Huge.xml"),
    );
  });

  it("reads at most 2 MB + 1 byte, and rejects a file that grew past 2 MB after listing", async () => {
    const fs = fakeFs(BUILDS, {
      "Small.xml": { content: build(), mtimeMs: T1 },
      // A stale size: the file grew after it was listed, and the re-check still sees the old size.
      "Grown.xml": { content: build("x".repeat(MB2)), mtimeMs: T2, size: 100 },
    });

    await expect(latestBuild(BUILDS, fs)).resolves.toMatchObject({ name: "Small" });
    expect(fs.readFile).toHaveBeenCalledWith(win32.join(BUILDS, "Grown.xml"), MB2 + 1);
    for (const [, limit] of fs.readFile.mock.calls) expect(limit).toBe(MB2 + 1);
  });

  it("skips xml that is not a PoB2 build and tries the next newest", async () => {
    const fs = fakeFs(BUILDS, {
      "Build.xml": { content: build(), mtimeMs: T1 },
      "Notes.xml": { content: "<notes>hi</notes>", mtimeMs: T2 },
      "PoB1.xml": { content: "<PathOfBuilding>", mtimeMs: T3 },
      "Late.xml": { content: `<x>${" ".repeat(600)}<PathOfBuilding2>`, mtimeMs: T3 },
    });

    await expect(latestBuild(BUILDS, fs)).resolves.toMatchObject({ name: "Build" });
  });

  it("does not follow symlinks or junctions, nor open other entry types", async () => {
    const fs = fakeFs(BUILDS, {
      "Real.xml": { content: build(), mtimeMs: T1 },
      "Linked.xml": "symlink",
      Elsewhere: "symlink",
      "Pipe.xml": "other",
    });

    await expect(latestBuild(BUILDS, fs)).resolves.toMatchObject({ name: "Real" });
    expect(fs.readdir).toHaveBeenCalledTimes(1);
    expect(new Set(fs.stat.mock.calls.map(([path]) => path))).toEqual(
      new Set([win32.join(BUILDS, "Real.xml")]),
    );
  });

  it("stops three folders below the builds folder", async () => {
    const fs = fakeFs(BUILDS, {
      "Top.xml": { content: build(), mtimeMs: T1 },
      a: { b: { c: { "Three.xml": { content: build(), mtimeMs: T2 }, d: {} } } },
    });

    await expect(latestBuild(BUILDS, fs)).resolves.toMatchObject({ name: "Three" });
    expect(fs.readdir).not.toHaveBeenCalledWith(win32.join(BUILDS, "a", "b", "c", "d"));

    const deeper = fakeFs(BUILDS, {
      "Top.xml": { content: build(), mtimeMs: T1 },
      a: { b: { c: { d: { "Four.xml": { content: build(), mtimeMs: T2 } } } } },
    });
    await expect(latestBuild(BUILDS, deeper)).resolves.toMatchObject({ name: "Top" });
  });

  it("looks at no more than 500 entries", async () => {
    const tree: FakeDir = {};
    for (let i = 0; i < 600; i++) {
      tree[`b${String(i).padStart(3, "0")}.xml`] = { content: build(), mtimeMs: T1 + i };
    }
    const fs = fakeFs(BUILDS, tree);

    const found = await latestBuild(BUILDS, fs);

    expect(found?.name).toBe("b499");
    expect(new Set(fs.stat.mock.calls.map(([path]) => path)).size).toBe(500);
  });

  it("never leaves the chosen folder, even if a name holds a path", async () => {
    const fs = fakeFs("C:\\", {
      Secret: { "Out.xml": { content: build(), mtimeMs: T3 } },
      Users: {
        me: {
          OneDrive: {
            Documents: {
              "Path of Building (PoE2)": {
                Builds: {
                  "In.xml": { content: build(), mtimeMs: T1 },
                  "..\\..\\..\\..\\..\\..\\Secret\\Out.xml": { content: build(), mtimeMs: T3 },
                  "..": { content: build(), mtimeMs: T3 },
                },
              },
            },
          },
        },
      },
    });

    await expect(latestBuild(BUILDS, fs)).resolves.toMatchObject({ name: "In" });
    for (const [path] of fs.stat.mock.calls) {
      expect(path.startsWith(BUILDS + "\\")).toBe(true);
    }
  });

  it("re-reads once when the file changes while it is read", async () => {
    const file: FakeFile = { content: build("half"), mtimeMs: T1 };
    const fs = fakeFs(BUILDS, { "Live.xml": file });
    fs.readFile.mockImplementationOnce(async () => {
      const text = file.content;
      file.content = build("whole");
      file.mtimeMs = T2;
      return Buffer.from(text);
    });

    await expect(latestBuild(BUILDS, fs)).resolves.toMatchObject({
      xml: build("whole"),
      savedAt: new Date(T2).toISOString(),
    });
    expect(fs.readFile).toHaveBeenCalledTimes(2);
  });

  it("returns null, without throwing, for a missing or empty folder", async () => {
    await expect(latestBuild(BUILDS, fakeFs("D:\\", {}))).resolves.toBeNull();
    await expect(latestBuild(BUILDS, fakeFs(BUILDS, {}))).resolves.toBeNull();
  });

  it("skips files that vanish or cannot be read", async () => {
    const fs = fakeFs(BUILDS, {
      "Kept.xml": { content: build(), mtimeMs: T1 },
      "Locked.xml": { content: build(), mtimeMs: T2 },
    });
    fs.readFile.mockImplementation(async (path: string) => {
      if (path.endsWith("Locked.xml")) throw new Error("EBUSY");
      return Buffer.from(build());
    });

    await expect(latestBuild(BUILDS, fs)).resolves.toMatchObject({ name: "Kept" });
  });
});
