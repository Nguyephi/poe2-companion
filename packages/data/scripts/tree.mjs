/** What the two update scripts share about GGG's passive tree export. */

export const TREE_REPO = "grindinggear/poe2-skilltree-export";
/**
 * The export's tag for each patch ("1.0.0" for patch 1.0.0.5.3). Pinned, so a later patch never
 * silently pairs new data with an old tree.
 */
export const TREE_TAGS = { "1.0.0.5.3": "1.0.0" };

/** The snapshot's text. One node per line, so a patch's diff stays readable. */
export const writeTree = (tree) =>
  `{\n"classes": ${JSON.stringify(tree.classes)},\n"bounds": ${JSON.stringify(tree.bounds)},\n"nodes": [\n${tree.nodes.map((node) => JSON.stringify(node)).join(",\n")}\n]\n}\n`;
