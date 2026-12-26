/** Where nodes are drawn. The rules of allocation keep using the data's own links. */

interface LayoutNode {
  id: number;
  kind: string;
  x: number;
  y: number;
  links: readonly number[];
  ascendancy?: string;
  curves?: readonly (readonly [number, number, number])[];
  unlock?: { ascendancy?: string };
  blighted?: true;
}

/**
 * The main tree plus the chosen ascendancy, moved into the middle as in the game: `offset` leads
 * from the ascendancy's start to the middle of its picture, which goes to the middle of the tree.
 * Left out are the other ascendancies, nodes that only another ascendancy unlocks, and nodes that
 * can never be allocated from the tree (anoints and Sinister sockets, which hang loose).
 */
export function layoutTree<T extends LayoutNode>(
  nodes: readonly T[],
  ascendancy: string | null,
  offset: readonly [number, number] = [0, 0],
) {
  const start = nodes.find((n) => n.ascendancy === ascendancy && n.kind === "ascendancy-start");
  const dx = -(start?.x ?? 0) - offset[0];
  const dy = -(start?.y ?? 0) - offset[1];
  const shown = nodes.flatMap((n): T[] => {
    if (n.blighted) return [];
    if (!n.ascendancy) return n.unlock?.ascendancy && n.unlock.ascendancy !== ascendancy ? [] : [n];
    if (n.ascendancy !== ascendancy) return [];
    const curves = n.curves?.map(([to, x, y]) => [to, x + dx, y + dy] as const);
    return [{ ...n, x: n.x + dx, y: n.y + dy, ...(curves ? { curves } : {}) }];
  });
  const group = new Map(shown.map((n) => [n.id, n.ascendancy ?? null]));
  return {
    nodes: shown.map((n) => ({
      ...n,
      links: n.links.filter((to) => group.get(to) === (n.ascendancy ?? null)),
    })),
  };
}
