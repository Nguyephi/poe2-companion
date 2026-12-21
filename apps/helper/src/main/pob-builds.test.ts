import { win32 } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { findBuildsFolder, latestBuild, type PobFs } from "./pob-builds";

const DOCS = "C:\\Users\\me\\OneDrive\\Documents";
const POB = win32.join(DOCS, "Path of Building (PoE2)");
const BUILDS = win32.join(POB, "Builds");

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
    readFile: vi.fn(async (path: string) => {
      const entry = find(path);
      if (entry === undefined || !isFile(entry)) throw new Error(`ENOENT ${path}`);
      return entry.content;
    }),
  } satisfies PobFs;
  return fs;
}

const T1 = Date.UTC(2026, 11, 1, 10, 0, 0);
const T2 = Date.UTC(2026, 11, 2, 10, 0, 0);
const T3 = Date.UTC(2026, 11, 3, 10, 0, 0);

describe("findBuildsFolder", () => {
  const settingsXml = (misc: string) =>
    `<?xml version="1.0"?>\n<PathOfBuilding2>\n\t<Misc betaTest="false" ${misc}/>\n</PathOfBuilding2>`;
  const readerFor = (text: string | null) =>
    vi.fn(async (path: string) => {
      if (text === null || path !== win32.join(POB, "Settings.xml")) throw new Error("ENOENT");
      return text;
    });

  it("uses the helper setting first, without reading PoB's settings", async () => {
    const readFile = readerFor(settingsXml('buildPath="D:/Other/"'));

    await expect(
      findBuildsFolder({ documents: DOCS, override: "E:\\PoB builds", readFile }),
    ).resolves.toBe("E:\\PoB builds");
    expect(readFile).not.toHaveBeenCalled();
  });

  it("uses buildPath from PoB's Settings.xml when it is absolute", async () => {
    const readFile = readerFor(settingsXml('buildPath="D:/Games/PoB &amp; builds/"'));

    await expect(findBuildsFolder({ documents: DOCS, override: "", readFile })).resolves.toBe(
      "D:/Games/PoB & builds/",
    );
  });

  it("falls back to Documents (OneDrive here) when Settings.xml has no buildPath", async () => {
    const readFile = readerFor(settingsXml('decimalSeparator="."'));

    await expect(findBuildsFolder({ documents: DOCS, override: "", readFile })).resolves.toBe(
      BUILDS,
    );
  });

  it.each(["Builds/", "/builds", "", "C:relative", "D:/bad\u0001name"])(
    "ignores the unusable buildPath %j",
    async (buildPath) => {
      const readFile = readerFor(settingsXml(`buildPath="${buildPath}"`));

      await expect(findBuildsFolder({ documents: DOCS, override: "", readFile })).resolves.toBe(
        BUILDS,
      );
    },
  );

  it("ignores a buildPath that is not on the Misc node", async () => {
    const readFile = readerFor(
      `<PathOfBuilding2><Other buildPath="D:/x/"/><Misc a="1"/></PathOfBuilding2>`,
    );

    await expect(findBuildsFolder({ documents: DOCS, override: "", readFile })).resolves.toBe(
      BUILDS,
    );
  });

  it("falls back to the default when Settings.xml is missing or unreadable", async () => {
    await expect(
      findBuildsFolder({ documents: DOCS, override: "", readFile: readerFor(null) }),
    ).resolves.toBe(BUILDS);
    await expect(
      findBuildsFolder({ documents: DOCS, override: "", readFile: readerFor("<<<garbage") }),
    ).resolves.toBe(BUILDS);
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

  it("skips files over 5 MB without reading them", async () => {
    const fs = fakeFs(BUILDS, {
      "Small.xml": { content: build(), mtimeMs: T1 },
      "Huge.xml": { content: build(), mtimeMs: T2, size: 5 * 1024 * 1024 + 1 },
    });

    await expect(latestBuild(BUILDS, fs)).resolves.toMatchObject({ name: "Small" });
    expect(fs.readFile).not.toHaveBeenCalledWith(win32.join(BUILDS, "Huge.xml"));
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
      return text;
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
      return build();
    });

    await expect(latestBuild(BUILDS, fs)).resolves.toMatchObject({ name: "Kept" });
  });
});
