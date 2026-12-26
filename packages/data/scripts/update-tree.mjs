/**
 * Rewrites the passive tree of an existing snapshot, and fetches the pictures GGG publishes with it.
 *   pnpm data:tree 1.0.0.5.3
 * Both come from the export's tag for that patch, so this works after the other source has moved on
 * to a newer patch. The pictures are GGG's: they go to apps/web/public/tree-art/ and nowhere else,
 * so that they can be removed by deleting that folder (the page then draws its own shapes).
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { artName, trimPassiveTree, validatePassiveTree } from "../src/passive-tree.ts";
import { TREE_REPO, TREE_TAGS, writeTree } from "./tree.mjs";

const USER_AGENT =
  "poe2-companion-data-update (https://github.com/Nguyephi/poe2-companion; fetches game data once per patch)";
const patch = process.argv[2] ?? "";
const tag = TREE_TAGS[patch];
if (!tag) {
  console.error("Usage: pnpm data:tree <patch>, for a patch listed in scripts/tree.mjs");
  process.exit(1);
}
const BASE = `https://raw.githubusercontent.com/${TREE_REPO}/${tag}/`;
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const here = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const get = async (path) => {
  const response = await fetch(BASE + path, {
    headers: { "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) throw new Error(`${BASE}${path} answered ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
};
const json = (bytes) => JSON.parse(new TextDecoder().decode(bytes));

const manifestPath = here(`data/${patch}/manifest.json`);
const manifest = JSON.parse(await readFile(manifestPath, "utf8"));

const treeBytes = await get("data.json");
const tree = validatePassiveTree(trimPassiveTree(json(treeBytes)));
const body = writeTree(tree);

const classes = tree.classes.filter((c) => c.ascendancies.length > 0).map((c) => c.name);
const sheets = [
  "frame",
  "group-background",
  "mastery-effect-active",
  "skills",
  "skills-disabled",
  ...classes.map((name) => `background-${name.toLowerCase()}`),
];
/** Where each picture is on its sheet: `[x, y, width, height]`, by sheet and then name. */
const sprites = {};
const pictures = [];
for (const sheet of sheets) {
  const { frames, meta } = json(await get(`assets/${sheet}.json`));
  if (meta.image !== `${sheet}.webp` || Number(meta.scale) !== 0.5) {
    throw new Error(`${sheet}: unexpected image or scale`);
  }
  sprites[sheet] = Object.fromEntries(
    Object.entries(frames).map(([key, { frame }]) => {
      const colon = key.indexOf(":");
      const kind = key.slice(0, colon);
      // An icon is on the sheet once for each size it is used at.
      const size = /^(normal|notable|keystone)(Active|Inactive)$/.exec(kind)?.[1];
      const name = artName(key.slice(colon + 1));
      return [size ? `${size}:${name}` : name, [frame.x, frame.y, frame.w, frame.h]];
    }),
  );
  pictures.push([`${sheet}.webp`, await get(`assets/${sheet}.webp`)]);
}
// One map serves both sheets of icons, so they must agree.
if (JSON.stringify(sprites.skills) !== JSON.stringify(sprites["skills-disabled"])) {
  throw new Error("The two icon sheets are laid out differently");
}
delete sprites["skills-disabled"];

const artDir = here("../../apps/web/public/tree-art");
await mkdir(artDir, { recursive: true });
for (const [name, bytes] of pictures) await writeFile(`${artDir}/${name}`, bytes);
await writeFile(`${artDir}/sprites.json`, `${JSON.stringify(sprites)}\n`);

await writeFile(here(`data/${patch}/passive-tree.json`), body);
const file = manifest.files.find((entry) => entry.path === "passive-tree.json");
Object.assign(file, { count: tree.nodes.length, sha256: sha256(body) });
const source = manifest.sources.find((entry) => entry.name.startsWith("GGG passive tree export"));
Object.assign(source, { bytes: treeBytes.length, sha256: sha256(treeBytes) });
await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

const size = pictures.reduce((sum, [, bytes]) => sum + bytes.length, 0);
console.log(
  `${tree.nodes.length} passive nodes for ${patch}, and ${pictures.length} pictures (${(size / 1e6).toFixed(1)} MB) in apps/web/public/tree-art/`,
);
