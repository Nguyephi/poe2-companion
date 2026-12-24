/** Where nodes are drawn. The rules of allocation keep using the data's own links. */

interface LayoutNode {
  id: number;
  x: number;
  y: number;
  links: readonly number[];
  ascendancy?: string;
}

/** The widest the chosen ascendancy may be drawn: the class starts sit about 1,450 from the middle. */
const MAX_SPAN = 2000;

/**
 * The main tree plus the chosen ascendancy, moved into the empty middle. The other ascendancies are
 * left out. `top` is the upper edge of what was put in the middle (0 with no ascendancy).
 */
export function layoutTree<T extends LayoutNode>(nodes: readonly T[], ascendancy: string | null) {
  const own = nodes.filter((n) => ascendancy !== null && n.ascendancy === ascendancy);
  const xs = own.map((n) => n.x);
  const ys = own.map((n) => n.y);
  const midX = own.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : 0;
  const midY = own.length ? (Math.min(...ys) + Math.max(...ys)) / 2 : 0;
  const span = own.length
    ? Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))
    : 0;
  const scale = span > MAX_SPAN ? MAX_SPAN / span : 1;
  const moved = own.map((n) => ({ ...n, x: (n.x - midX) * scale, y: (n.y - midY) * scale }));

  const shown: T[] = [...nodes.filter((n) => !n.ascendancy), ...moved];
  const group = new Map(shown.map((n) => [n.id, n.ascendancy ?? null]));
  return {
    nodes: shown.map((n) => ({
      ...n,
      links: n.links.filter((to) => group.get(to) === (n.ascendancy ?? null)),
    })),
    top: moved.length ? Math.min(...moved.map((n) => n.y)) : 0,
  };
}
