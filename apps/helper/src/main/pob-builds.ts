/**
 * Finds and reads Path of Building 2's saved builds. Read-only: this file opens PoB2's builds folder
 * for reading and nothing else (pinned by fs-rules.test.ts). It reads only .xml files inside that
 * folder, never PoB's own settings. A path from the helper setting is untrusted: it is only ever
 * read from, never run.
 */
import { createReadStream } from "node:fs";
import { lstat, readdir } from "node:fs/promises";
import { win32 } from "node:path";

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
  /** The file's first `limit` bytes at most, however long it is by now. */
  readFile(path: string, limit: number): Promise<Buffer>;
}

export const nodePobFs: PobFs = {
  readdir: (path) => readdir(path, { withFileTypes: true }),
  stat: (path) => lstat(path),
  readFile: (path, limit) =>
    new Promise((resolve, reject) => {
      const chunks: Buffer[] = [];
      // `end` is inclusive. Opened for reading only (the default flag, "r").
      createReadStream(path, { start: 0, end: limit - 1 })
        .on("data", (chunk) => chunks.push(chunk as Buffer))
        .on("error", reject)
        .on("end", () => resolve(Buffer.concat(chunks)));
    }),
};

const POB_DIR = "Path of Building (PoE2)";
const MAX_DEPTH = 3;
const MAX_ENTRIES = 500;
/** Builds larger than this are skipped. item-server.ts's MAX_BUILD_FRAME assumes this cap. */
const MAX_SIZE = 2 * 1024 * 1024;
/** Newest files tried before giving up, so a folder of non-builds is not read whole. */
const MAX_READS = 20;
const SIGNATURE_WITHIN = 500;

/**
 * The folder PoB2 saves builds in: the helper setting if set, else
 * <Documents>\Path of Building (PoE2)\Builds. Nothing is read to decide it.
 */
export function findBuildsFolder({
  documents,
  override,
}: {
  documents: string;
  override: string;
}): string {
  return override || win32.join(documents, POB_DIR, "Builds");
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
    // One byte over the cap is enough to tell that the file grew past it since it was listed.
    const bytes = await fs.readFile(file.path, MAX_SIZE + 1);
    if (bytes.length > MAX_SIZE) return null;
    const xml = bytes.toString("utf8");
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
