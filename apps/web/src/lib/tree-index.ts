/** A grid over the tree's nodes, so a pointer can find the node under it without scanning all. */

const CELL = 500;

export interface Positioned {
  id: number;
  x: number;
  y: number;
  /** How far from its centre the node is drawn, in world units: a click on it counts anywhere. */
  reach?: number;
}

export interface TreeIndex {
  /** The id of the closest node within `radius` of the point, or null. */
  nearest(x: number, y: number, radius: number): number | null;
}

const cellOf = (value: number) => Math.floor(value / CELL);

export function buildIndex(nodes: readonly Positioned[]): TreeIndex {
  const widest = Math.max(0, ...nodes.map((node) => node.reach ?? 0));
  const cells = new Map<string, Positioned[]>();
  for (const node of nodes) {
    const key = `${cellOf(node.x)},${cellOf(node.y)}`;
    const cell = cells.get(key);
    if (cell) cell.push(node);
    else cells.set(key, [node]);
  }

  return {
    nearest(x, y, radius) {
      let best: number | null = null;
      let bestDistance = Infinity;
      const look = Math.max(radius, widest);
      for (let cx = cellOf(x - look); cx <= cellOf(x + look); cx++) {
        for (let cy = cellOf(y - look); cy <= cellOf(y + look); cy++) {
          for (const node of cells.get(`${cx},${cy}`) ?? []) {
            const distance = (node.x - x) ** 2 + (node.y - y) ** 2;
            const near = Math.max(radius, node.reach ?? 0);
            if (distance <= near * near && distance < bestDistance) {
              best = node.id;
              bestDistance = distance;
            }
          }
        }
      }
      return best;
    },
  };
}
