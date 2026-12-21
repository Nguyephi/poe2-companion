/**
 * Pins the helper rule in CLAUDE.md: the helper reads the clipboard, Client.txt and PoB2's builds
 * folder, and writes only its own settings file (later also .build and .filter files). It never
 * writes, renames, deletes or creates anything in PoB2's folders.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(__dirname, "..");

const WRITE_FUNCTIONS = [
  "writeFile",
  "appendFile",
  "rename",
  "unlink",
  "rm",
  "rmdir",
  "mkdir",
  "mkdtemp",
  "createWriteStream",
  "copyFile",
  "cp",
  "truncate",
  "symlink",
  "link",
  "open",
];
const writeCall = new RegExp(
  `\\b(${WRITE_FUNCTIONS.join("|")})(Sync)?\\s*\\(|\\bfs\\.promises\\b|\\bfsPromises\\b`,
  "g",
);

/** Files allowed to write, and what with. index.ts saves the helper's own settings file. */
const ALLOWED: Record<string, string[]> = {
  "main/index.ts": ["writeFileSync("],
};

/** The only fs functions the PoB2 files may import. */
const POB_READS = new Set(["readdir", "lstat", "stat", "readFile", "createReadStream", "watch"]);
const POB_FILES = ["main/pob-builds.ts", "main/pob-watch.ts"];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return entry.name.endsWith(".ts") && !entry.name.endsWith(".test.ts") ? [path] : [];
  });
}

const files = sourceFiles(SRC).map((path) => ({
  name: relative(SRC, path).replaceAll("\\", "/"),
  text: readFileSync(path, "utf8"),
}));

describe("helper file-system rule", () => {
  it("finds the helper's source files, including the PoB2 ones", () => {
    const names = files.map((f) => f.name);
    expect(names).toContain("main/index.ts");
    for (const name of POB_FILES) expect(names).toContain(name);
  });

  it.each(files.map((f) => [f.name, f.text] as const))(
    "%s calls no write-type fs function beyond what it is allowed",
    (name, text) => {
      const calls = [...text.matchAll(writeCall)].map((m) => m[0].replace(/\s+/g, ""));
      const allowed = ALLOWED[name] ?? [];
      expect(calls.filter((call) => !allowed.includes(call))).toEqual([]);
    },
  );

  // PoB's Settings.xml holds its OAuth tokens. The helper reads only the builds folder's .xml files.
  it.each(files.map((f) => [f.name, f.text] as const))(
    "%s never mentions PoB's Settings.xml",
    (_name, text) => {
      expect(text).not.toMatch(/settings\.xml/i);
    },
  );

  it.each(POB_FILES)("%s sets no open flags, so streams open for reading only", (name) => {
    const text = files.find((f) => f.name === name)?.text ?? "";
    expect(text).not.toMatch(/\bflags?\s*:/);
  });

  it.each(POB_FILES)("%s imports only read functions from fs, by name", (name) => {
    const text = files.find((f) => f.name === name)?.text ?? "";
    expect(text).not.toMatch(/\brequire\s*\(|\bimport\s*\(/);

    const fsImports = [
      ...text.matchAll(/import\s+([^;]*?)\s+from\s+["'](?:node:)?fs(?:\/promises)?["']/g),
    ];
    for (const [, clause = ""] of fsImports) {
      // A namespace or default import would hide which functions are used.
      expect(clause).toMatch(/^(type\s+)?\{[^}]*\}$/);
      const names = clause
        .replace(/^type\s+/, "")
        .slice(1, -1)
        .split(",")
        .map((part) => part.trim().replace(/^type\s+/, ""))
        .filter(Boolean)
        .map((part) => part.split(/\s+as\s+/)[0] ?? "");
      const isTypeOnly = clause.startsWith("type");
      for (const imported of names) {
        if (isTypeOnly || /^[A-Z]/.test(imported)) continue; // types such as Dirent
        expect(POB_READS).toContain(imported);
      }
    }
  });
});
