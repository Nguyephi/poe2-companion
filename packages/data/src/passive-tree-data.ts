/**
 * The passive tree of the current snapshot. Separate from `index.ts` so that code which only needs
 * base items or mods does not carry the tree (about 1 MB) with it: import it as
 * `@poe2/data/passive-tree`.
 */
import snapshot from "../data/1.0.0.5.3/passive-tree.json";
import { validatePassiveTree, type PassiveNode } from "./passive-tree";

export type {
  NodeKind,
  NodeOverride,
  PassiveClass,
  PassiveNode,
  PassiveTree,
} from "./passive-tree";

const TREE = validatePassiveTree(snapshot);
const BY_ID = new Map(TREE.nodes.map((node) => [node.id, node]));

/** The whole tree: classes, every node with its position and links, and its bounds. */
export const passiveTree = TREE;

/** A node by the id a PoB2 build lists. */
export const passiveNode = (id: number): PassiveNode | undefined => BY_ID.get(id);

/** The nodes a node connects to. */
export const passiveNeighbours = (id: number): PassiveNode[] =>
  (BY_ID.get(id)?.links ?? []).flatMap((link) => BY_ID.get(link) ?? []);
