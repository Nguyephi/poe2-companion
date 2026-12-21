/**
 * Finds and reads Path of Building 2's saved builds. Read-only: this file opens PoB2's folders for
 * reading and nothing else (pinned by fs-rules.test.ts). Paths from PoB's Settings.xml or the helper
 * setting are untrusted: they are only ever read from, never run.
 */
import { lstat, readdir, readFile } from "node:fs/promises";
import { win32 } from "node:path";
import { isWindowsFolderPath } from "./settings";

export interface PobBuild {
  /** File name without .xml. */
  name: string;
  /** When the file was last saved, ISO 8601. */
  savedAt: string;
  /** Size in bytes, to tell saves apart. */
  size: number;
  xml: string;
}

interface PobDirEntry {
  name: string;
  isFile(): boolean;
  isDirectory(): boolean;
  isSymbolicLink(): boolean;
}

/** The file system calls this file needs; all of them read. `stat` must not follow links. */
export interface PobFs {
  readdir(path: string): Promise<PobDirEntry[]>;
  stat(path: string): Promise<{ size: number; mtimeMs: number; isFile(): boolean }>;
  readFile(path: string): Promise<string>;
}

export const nodePobFs: PobFs = {
  readdir: (path) => readdir(path, { withFileTypes: true }),
  stat: (path) => lstat(path),
  readFile: (path) => readFile(path, "utf8"),
};

const POB_DIR = "Path of Building (PoE2)";
const MAX_DEPTH = 3;
const MAX_ENTRIES = 500;
const MAX_SIZE = 5 * 1024 * 1024;
/** Newest files tried before giving up, so a folder of non-builds is not read whole. */
const MAX_READS = 20;
const SIGNATURE_WITHIN = 500;

const decodeXml = (text: string) =>
  text.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, entity: string) => {
    const named: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
    const lower = entity.toLowerCase();
    if (lower in named) return named[lower] ?? "";
    const code = lower.startsWith("#x") ? parseInt(lower.slice(2), 16) : parseInt(lower.slice(1));
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
  });

/** The buildPath attribute of PoB's <Misc> node, read without an XML parser. */
function buildPathFrom(settingsXml: string): string | null {
  const match = /<Misc\b[^>]*?\sbuildPath\s*=\s*(?:"([^"]*)"|'([^']*)')/.exec(settingsXml);
  if (!match) return null;
  return decodeXml(match[1] ?? match[2] ?? "");
}

/**
 * The folder PoB2 saves builds in: the helper setting if set, else PoB's own buildPath setting if
 * it is a full path, else <Documents>\Path of Building (PoE2)\Builds.
 */
export async function findBuildsFolder({
  documents,
  override,
  readFile,
}: {
  documents: string;
  override: string;
  readFile: (path: string) => Promise<string>;
}): Promise<string> {
  if (override) return override;
  const pobDir = win32.join(documents, POB_DIR);
  try {
    const buildPath = buildPathFrom(await readFile(win32.join(pobDir, "Settings.xml")));
    if (buildPath && isWindowsFolderPath(buildPath)) return buildPath;
  } catch {
    // No Settings.xml: PoB2 uses its default folder.
  }
  return win32.join(pobDir, "Builds");
}

interface Candidate {
  path: string;
  name: string;
  size: number;
  mtimeMs: number;
}

/** A plain entry name: no separators, and not . or .., so joining it stays inside the folder. */
const isPlainName = (name: string) =>
  name !== "" && name !== "." && name !== ".." && !/[\\/:]/.test(name);

async function listXmlFiles(folder: string, fs: PobFs): Promise<Candidate[]> {
  const found: Candidate[] = [];
  let seen = 0;
  const walk = async (dir: string, depth: number): Promise<void> => {
    let entries: PobDirEntry[];
    try {
      entries = await fs.readdir(dir);
    } catch {
      return;
    }
    for (const entry of entries) {
      if (seen >= MAX_ENTRIES) return;
      seen++;
      if (!isPlainName(entry.name) || entry.isSymbolicLink()) continue;
      const path = win32.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (depth < MAX_DEPTH) await walk(path, depth + 1);
      } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".xml")) {
        try {
          const stats = await fs.stat(path);
          if (stats.isFile() && stats.size <= MAX_SIZE) {
            found.push({
              path,
              name: entry.name.slice(0, -4),
              size: stats.size,
              mtimeMs: stats.mtimeMs,
            });
          }
        } catch {
          // Gone since the listing.
        }
      }
    }
  };
  await walk(folder, 0);
  return found;
}

/** Reads a candidate, once more if it changed meanwhile. Null if it is not a PoB2 build. */
async function readBuild(file: Candidate, fs: PobFs): Promise<PobBuild | null> {
  let before = { size: file.size, mtimeMs: file.mtimeMs };
  for (let attempt = 0; attempt < 2; attempt++) {
    const xml = await fs.readFile(file.path);
    const after = await fs.stat(file.path);
    if (!after.isFile() || after.size > MAX_SIZE) return null;
    const changed = after.mtimeMs !== before.mtimeMs || after.size !== before.size;
    if (changed && attempt === 0) {
      before = { size: after.size, mtimeMs: after.mtimeMs };
      continue;
    }
    if (!xml.slice(0, SIGNATURE_WITHIN).includes("<PathOfBuilding2")) return null;
    return {
      name: file.name,
      savedAt: new Date(after.mtimeMs).toISOString(),
      size: after.size,
      xml,
    };
  }
  return null;
}

/** The most recently saved PoB2 build in the folder, or null. Never throws. */
export async function latestBuild(folder: string, fs: PobFs): Promise<PobBuild | null> {
  try {
    const files = await listXmlFiles(folder, fs);
    files.sort((a, b) => b.mtimeMs - a.mtimeMs);
    for (const file of files.slice(0, MAX_READS)) {
      try {
        const build = await readBuild(file, fs);
        if (build) return build;
      } catch {
        // Locked or gone: try the next newest.
      }
    }
  } catch {
    // Unexpected; treat as no build.
  }
  return null;
}
