/**
 * Fetches the game data we use for one patch and writes the trimmed snapshot.
 *   pnpm data:update 1.0.0.5.3            (refuses to replace an existing snapshot)
 *   pnpm data:update 1.0.0.5.3 --force    (replaces it)
 * The raw download goes to packages/data/raw/<patch>/ (git-ignored); the snapshot and its
 * manifest go to packages/data/data/<patch>/ (committed). Needs network, and only this script does.
 * Plain JavaScript on purpose: type-checking it needs @types/node, which is not a dependency yet.
 * It imports a .ts file, so it needs Node 22.18 or newer (type stripping on by default).
 */
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, rename, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { trimBaseItems, validateBaseItems } from "../src/base-items.ts";
import { trimLocalMods, validateLocalMods } from "../src/mods.ts";
import { trimPassiveTree, validatePassiveTree } from "../src/passive-tree.ts";

const INDEX = "https://repoe-fork.github.io/poe2/";
const SOURCE = `${INDEX}base_items.min.json`;
const MODS_SOURCE = `${INDEX}mods.min.json`;
// GGG's own export of the passive tree, tagged per release ("1.0.0" for patch 1.0.0.5.3).
const TREE_REPO = "grindinggear/poe2-skilltree-export";
const USER_AGENT =
  "poe2-companion-data-update (https://github.com/Nguyephi/poe2-companion; fetches game data once per patch)";

const patch = process.argv[2];
const force = process.argv.includes("--force");
if (!patch || !/^\d+(\.\d+){4}$/.test(patch)) {
  console.error("Usage: pnpm data:update <patch> [--force], for example 1.0.0.5.3");
  process.exit(1);
}

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const here = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const get = async (url) => {
  const response = await fetch(url, {
    headers: { "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
};

const outDir = here(`data/${patch}`);
if (existsSync(outDir) && !force) {
  console.error(`data/${patch}/ already exists. Pass --force to replace it.`);
  process.exit(1);
}

// The source only serves its latest data, so check that the patch we were given is that one.
const indexPage = new TextDecoder().decode(await get(INDEX));
const served = /PoE2 version ([\d.]+)/.exec(indexPage)?.[1];
if (served !== patch) {
  console.error(
    `The source serves patch ${served ?? "(unknown)"}, not ${patch}. Nothing was written. ` +
      "Pass the patch it serves, or find an archived export of the patch you want.",
  );
  process.exit(1);
}

const bytes = await get(SOURCE);
const rawDir = here(`raw/${patch}`);
await mkdir(rawDir, { recursive: true });
await writeFile(`${rawDir}/base_items.min.json`, bytes);

const parseObject = (data, what) => {
  const parsed = JSON.parse(new TextDecoder().decode(data));
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error(`The ${what} file is not an object`);
  }
  return parsed;
};
// Pinned per patch, so a later patch never silently pairs new data with an old tree.
const TREE_TAGS = { "1.0.0.5.3": "1.0.0" };
const treeTag = TREE_TAGS[patch];
if (!treeTag) {
  console.error(
    `No passive tree tag is known for patch ${patch}. Add it to TREE_TAGS in scripts/update.mjs after checking ${TREE_REPO}'s releases.`,
  );
  process.exit(1);
}
const TREE_SOURCE = `https://raw.githubusercontent.com/${TREE_REPO}/${treeTag}/data.json`;
const treeBytes = await get(TREE_SOURCE);
await writeFile(`${rawDir}/passive-tree.json`, treeBytes);
const tree = validatePassiveTree(trimPassiveTree(parseObject(treeBytes, "passive tree")));
const modBytes = await get(MODS_SOURCE);
await writeFile(`${rawDir}/mods.min.json`, modBytes);
const rawMods = parseObject(modBytes, "mods");
const mods = validateLocalMods(trimLocalMods(rawMods));
// The base items read their hidden implicits (the Crone Knife's 25% cold) from the raw mods.
const items = validateBaseItems(trimBaseItems(parseObject(bytes, "base items"), rawMods));

// One base item per line keeps a patch's diff readable.
const lines = (list) => `[\n${list.map((entry) => JSON.stringify(entry)).join(",\n")}\n]\n`;
const body = lines(items);
const modsBody = lines(mods);
// One node per line, so a patch's diff stays readable.
const treeBody = `{\n"classes": ${JSON.stringify(tree.classes)},\n"bounds": ${JSON.stringify(tree.bounds)},\n"nodes": [\n${tree.nodes.map((node) => JSON.stringify(node)).join(",\n")}\n]\n}\n`;
const manifest = `${JSON.stringify(
  {
    patch,
    fetchedOn: new Date().toISOString().slice(0, 10),
    sources: [
      {
        name: "RePoE fork, PoE2 base_items",
        url: SOURCE,
        bytes: bytes.length,
        sha256: sha256(bytes),
      },
      {
        name: "RePoE fork, PoE2 mods (local mods only are kept)",
        url: MODS_SOURCE,
        bytes: modBytes.length,
        sha256: sha256(modBytes),
      },
      {
        name: `GGG passive tree export (${TREE_REPO}, tag ${treeTag})`,
        url: TREE_SOURCE,
        bytes: treeBytes.length,
        sha256: sha256(treeBytes),
      },
    ],
    files: [
      { path: "base-items.json", count: items.length, sha256: sha256(body) },
      { path: "mods.json", count: mods.length, sha256: sha256(modsBody) },
      { path: "passive-tree.json", count: tree.nodes.length, sha256: sha256(treeBody) },
    ],
  },
  null,
  2,
)}\n`;

// Write to temporary names, then rename, so a failure never leaves half a snapshot.
await mkdir(outDir, { recursive: true });
await writeFile(`${outDir}/base-items.json.tmp`, body);
await writeFile(`${outDir}/manifest.json.tmp`, manifest);
await writeFile(`${outDir}/mods.json.tmp`, modsBody);
await writeFile(`${outDir}/passive-tree.json.tmp`, treeBody);
await rename(`${outDir}/passive-tree.json.tmp`, `${outDir}/passive-tree.json`);
await rename(`${outDir}/mods.json.tmp`, `${outDir}/mods.json`);
await rename(`${outDir}/base-items.json.tmp`, `${outDir}/base-items.json`);
await rename(`${outDir}/manifest.json.tmp`, `${outDir}/manifest.json`);
console.log(
  `${items.length} base items, ${mods.length} local mods and ${tree.nodes.length} passive nodes for ${patch} written to data/${patch}/`,
);
