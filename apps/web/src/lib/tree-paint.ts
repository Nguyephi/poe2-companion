import { visibleBounds, type Size, type View } from "./tree-view";
import type { SearchKind } from "./tree-search";
import { THEMES, themeOf } from "./node-theme";

/** What painting needs of a node. */
export interface PaintNode {
  id: number;
  name: string;
  kind: SearchKind;
  x: number;
  y: number;
  links: readonly number[];
  hideLinks?: boolean;
  /** The node's text, which decides its colour. */
  stats?: readonly string[];
}

export interface PaintState {
  nodes: readonly PaintNode[];
  byId: ReadonlyMap<number, PaintNode>;
  view: View;
  size: Size;
  dpr: number;
  allocated: ReadonlySet<number>;
  /** The ids a search matched; null when nothing is being searched. */
  matches: ReadonlySet<number> | null;
  selectedId: number | null;
  hoveredId: number | null;
  /** Nodes the plan added to the character's tree. */
  added?: ReadonlySet<number>;
  /** Nodes of the character's tree the plan took away. */
  removed?: ReadonlySet<number>;
  /** What clicking the hovered node would allocate. */
  previewAdd?: ReadonlySet<number>;
  /** What clicking the hovered node would remove. */
  previewCut?: ReadonlySet<number>;
  /** Nodes the user keeps when the tree is filled. */
  pinned?: ReadonlySet<number>;
}

// Our own palette, after the look of the game's tree. Shape and size carry the kind; a node's
// colour says what it gives, and the legend and its text say the same.
const GOLD = "#cba75e";
const NODE = "#3a3428";
const RIM = "#7d6a42";
const SOCKET = "#4fbfa8";
const LINK = "#5a4b2e";
const TEXT = "#ece8df";
const MATCH = "#6fcf7f";
const CUT = "#ee6a5f";

/** Radius in world units, and the least it is drawn at, in pixels. */
export const SIZE: Record<SearchKind, number> = {
  small: 26,
  notable: 46,
  keystone: 70,
  mastery: 40,
  socket: 46,
  "ascendancy-start": 50,
};
const MIN_PX = 1.4;
const LABEL_SCALE = 0.3;
const MATCH_LABEL_SCALE = 0.12;
const MAX_LABELS = 80;

function shape(ctx: CanvasRenderingContext2D, kind: SearchKind, x: number, y: number, r: number) {
  ctx.beginPath();
  if (kind === "keystone" || kind === "mastery") {
    // A diamond.
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r, y);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r, y);
    ctx.closePath();
  } else {
    ctx.arc(x, y, r, 0, Math.PI * 2);
  }
}

/** Draws the whole tree for the current view. No state: the same input draws the same picture. */
export function paintTree(ctx: CanvasRenderingContext2D, state: PaintState) {
  const { nodes, byId, view, size, dpr, allocated, matches, selectedId, hoveredId } = state;
  const { added, removed, previewAdd, previewCut, pinned } = state;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size.width, size.height);

  const edge = visibleBounds(view, size);
  const margin = 120 / view.scale;
  const inView = (n: PaintNode) =>
    n.x > edge.minX - margin &&
    n.x < edge.maxX + margin &&
    n.y > edge.minY - margin &&
    n.y < edge.maxY + margin;
  const sx = (n: PaintNode) => n.x * view.scale + view.x;
  const sy = (n: PaintNode) => n.y * view.scale + view.y;
  const searching = matches !== null;

  // Links: one batch dim, one lit (both ends allocated). Each is drawn once, from the lower id.
  ctx.lineWidth = Math.max(8 * view.scale, 1);
  ctx.globalAlpha = searching ? 0.3 : 1;
  ctx.strokeStyle = LINK;
  ctx.beginPath();
  const lit: [PaintNode, PaintNode][] = [];
  for (const n of nodes) {
    if (n.hideLinks || !inView(n)) continue;
    for (const to of n.links) {
      const other = byId.get(to);
      if (!other || other.hideLinks || other.id < n.id) continue;
      if (allocated.has(n.id) && allocated.has(other.id)) lit.push([n, other]);
      else {
        ctx.moveTo(sx(n), sy(n));
        ctx.lineTo(sx(other), sy(other));
      }
    }
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
  if (lit.length > 0) {
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = Math.max(16 * view.scale, 2.5);
    ctx.beginPath();
    for (const [a, b] of lit) {
      ctx.moveTo(sx(a), sy(a));
      ctx.lineTo(sx(b), sy(b));
    }
    ctx.stroke();
  }

  // Nodes, in three layers so that the ones that matter sit on top.
  const plain: PaintNode[] = [];
  const mine: PaintNode[] = [];
  const found: PaintNode[] = [];
  for (const n of nodes) {
    if (!inView(n)) continue;
    if (matches?.has(n.id)) found.push(n);
    else if (allocated.has(n.id)) mine.push(n);
    else plain.push(n);
  }
  const radius = (n: PaintNode) => Math.max(SIZE[n.kind] * view.scale, MIN_PX);

  for (const [layer, fill, alpha] of [
    [plain, NODE, searching ? 0.3 : 1],
    [mine, GOLD, searching ? 0.5 : 1],
    [found, TEXT, 1],
  ] as const) {
    ctx.globalAlpha = alpha;
    for (const n of layer) {
      const x = sx(n);
      const y = sy(n);
      const r = radius(n);
      // The frame: dark in bronze until allocated, then gold.
      ctx.fillStyle = fill;
      shape(ctx, n.kind, x, y, r);
      ctx.fill();
      if (layer === plain) {
        ctx.strokeStyle = RIM;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      // The bigger kinds get a second rim, as their frames are heavier in the game.
      if (r > 5 && (n.kind === "notable" || n.kind === "keystone")) {
        ctx.strokeStyle = fill === NODE ? RIM : fill;
        ctx.lineWidth = n.kind === "keystone" ? 2 : 1;
        shape(ctx, n.kind, x, y, r * 1.22);
        ctx.stroke();
      }
      // The centre carries the colour of what the node gives.
      const theme = themeOf(n.stats ?? []);
      const core = n.kind === "socket" ? SOCKET : THEMES[theme].colour;
      ctx.globalAlpha = layer === plain ? alpha * 0.75 : alpha;
      ctx.fillStyle = core;
      shape(ctx, n.kind, x, y, r * 0.6);
      ctx.fill();
      ctx.globalAlpha = alpha;
      // Allocated nodes get a ring as well, so gold is not the only sign.
      if (layer === mine) {
        ctx.strokeStyle = GOLD;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x, y, r + 3, 0, Math.PI * 2);
        ctx.stroke();
      }
      // A hole marks a socket, whatever its colour.
      if (n.kind === "socket") {
        ctx.fillStyle = "#0d0e11";
        shape(ctx, n.kind, x, y, r * 0.3);
        ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1;

  // A ring around each match, so the match is not told by colour alone.
  ctx.strokeStyle = MATCH;
  ctx.lineWidth = 2;
  for (const n of found) {
    ctx.beginPath();
    ctx.arc(sx(n), sy(n), radius(n) + 5, 0, Math.PI * 2);
    ctx.stroke();
  }

  // The plan against the character, told by shape as well as colour: a ring and a plus for
  // what was added, a dashed ring and a cross for what was removed; the preview is dashed too.
  const mark = (
    ids: ReadonlySet<number> | undefined,
    colour: string,
    dashed: boolean,
    glyph?: "plus" | "cross",
  ) => {
    if (!ids || ids.size === 0) return;
    ctx.strokeStyle = colour;
    ctx.lineWidth = 2;
    ctx.setLineDash(dashed ? [4, 3] : []);
    for (const id of ids) {
      const n = byId.get(id);
      if (!n || !inView(n)) continue;
      const r = radius(n);
      ctx.beginPath();
      ctx.arc(sx(n), sy(n), r + 7, 0, Math.PI * 2);
      ctx.stroke();
      if (!glyph) continue;
      const g = Math.max(r * 0.6, 3);
      ctx.setLineDash([]);
      ctx.beginPath();
      if (glyph === "plus") {
        ctx.moveTo(sx(n) - g, sy(n));
        ctx.lineTo(sx(n) + g, sy(n));
        ctx.moveTo(sx(n), sy(n) - g);
        ctx.lineTo(sx(n), sy(n) + g);
      } else {
        ctx.moveTo(sx(n) - g, sy(n) - g);
        ctx.lineTo(sx(n) + g, sy(n) + g);
        ctx.moveTo(sx(n) + g, sy(n) - g);
        ctx.lineTo(sx(n) - g, sy(n) + g);
      }
      ctx.stroke();
      ctx.setLineDash(dashed ? [4, 3] : []);
    }
    ctx.setLineDash([]);
  };
  mark(added, GOLD, false, "plus");
  mark(removed, CUT, true, "cross");
  mark(previewAdd, TEXT, true);
  mark(previewCut, CUT, true, "cross");

  // A square around each node the user keeps: shape, not colour.
  if (pinned && pinned.size > 0) {
    ctx.strokeStyle = TEXT;
    ctx.lineWidth = 2;
    for (const id of pinned) {
      const n = byId.get(id);
      if (!n || !inView(n)) continue;
      const r = radius(n) + 4;
      ctx.strokeRect(sx(n) - r, sy(n) - r, r * 2, r * 2);
    }
  }

  // Names: notables and keystones when zoomed in; matches from further out.
  ctx.font = "12px system-ui, sans-serif";
  ctx.fillStyle = TEXT;
  ctx.textAlign = "center";
  let labels = 0;
  const label = (n: PaintNode) => {
    if (labels++ < MAX_LABELS) ctx.fillText(n.name, sx(n), sy(n) + radius(n) + 14);
  };
  // Matches first, so a crowded map never drops the nodes that were searched for.
  if (view.scale >= MATCH_LABEL_SCALE) for (const n of found) label(n);
  if (view.scale >= LABEL_SCALE) {
    for (const layer of [mine, plain]) {
      for (const n of layer) if (n.kind === "notable" || n.kind === "keystone") label(n);
    }
  }

  // Selected and hovered nodes get an outline.
  for (const [id, width] of [
    [hoveredId, 1.5],
    [selectedId, 3],
  ] as const) {
    const n = id === null ? undefined : byId.get(id);
    if (!n) continue;
    ctx.strokeStyle = TEXT;
    ctx.lineWidth = width;
    shape(ctx, n.kind, sx(n), sy(n), radius(n) + 4);
    ctx.stroke();
  }
}
