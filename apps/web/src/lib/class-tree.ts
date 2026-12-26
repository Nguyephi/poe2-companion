import type { PassiveNode, PassiveTree } from "@poe2/data/passive-tree";

/**
 * The tree's nodes as one class has them. Some nodes near a start give two classes different
 * things: the id, place and links are shared, and the class's own name, text and icon replace the
 * node's.
 */
export function nodesFor(tree: PassiveTree, className: string | null): PassiveNode[] {
  const overrides = tree.classes.find((c) => c.name === className)?.overrides;
  if (!overrides) return tree.nodes;
  const own = new Map(overrides.map((override) => [override.node, override]));
  return tree.nodes.map((node) => {
    const override = own.get(node.id);
    if (!override) return node;
    const { name, stats, kind, icon, attributes } = override;
    const { attributes: replaced, ...rest } = node;
    void replaced;
    return {
      ...rest,
      name,
      stats,
      kind,
      ...(icon ? { icon } : {}),
      ...(attributes ? { attributes } : {}),
    };
  });
}
