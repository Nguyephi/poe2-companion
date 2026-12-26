import { visibleBounds, type Size, type View } from "./tree-view";
import type { SearchKind } from "./tree-search";
import { THEMES, themeOf } from "./node-theme";
import { ART_SCALE, type TreeArt } from "./tree-art";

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
  ascendancy?: string;
  classStart?: readonly number[];
  icon?: string;
  /** A mastery's picture. */
  effect?: string;
  /** Links to nodes with a higher id that are arcs: the node, and the middle of the circle. */
  curves?: readonly (readonly [number, number, number])[];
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
  /** Of the matches, the allocated nodes a stat comes from: these stand out from the others. */
  giving?: ReadonlySet<number>;
  /** The colours of the stats locked on the map, for each node that has one of them. */
  tints?: ReadonlyMap<number, readonly string[]>;
  /** While stats are locked: the nodes of another one that is pointed at. */
  pointed?: ReadonlySet<number>;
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
  /** Nodes the user locked. */
  locked?: ReadonlySet<number>;
  /** The picture of a padlock; without it, or until it is there, a plain one is drawn. */
  padlock?: CanvasImageSource | null;
  /** The game's pictures; without them the map draws its own shapes. */
  art?: TreeArt | null;
  /** What to show in the middle, and how far the class's start is from the top, clockwise. */
  portrait?: { sheet: string; name: string; angle: number } | null;
}

// Our own palette, after the look of the game's tree. Without the game's pictures, shape and size
// carry the kind, and a node's colour hints at what it gives; its text says so.
const GOLD = "#cba75e";
const NODE = "#3a3428";
const RIM = "#7d6a42";
const SOCKET = "#4fbfa8";
const LINK = "#5a4f38";
const NEAR = "#a0643a";
const LIT = "#f3e6c4";
const TEXT = "#ece8df";
const MATCH = "#6fcf7f";
const GIVES = "#ffd76a";
const CUT = "#ee6a5f";
/** For locks: a red found nowhere else on the map but on what is being removed, which has a cross. */
const SEAL = "#ff4b36";
/** The least a padlock is drawn at, in pixels: still a padlock, and small enough not to cover the paths. */
const LOCK_PX = 17;

/** Radius in world units, and the least it is drawn at, in pixels. */
export const SIZE: Record<SearchKind, number> = {
  small: 42,
  notable: 66,
  keystone: 98,
  mastery: 40,
  socket: 66,
  "ascendancy-start": 40,
};
const MIN_PX = 1.4;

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

/** Below this size in pixels a picture is only a blur, and our own shapes read better. */
const ART_FROM = 3;

const sizeOf = (n: PaintNode) =>
  n.kind === "keystone" ? "keystone" : n.kind === "notable" ? "notable" : "normal";

/** The name of the frame around a node, as the export calls it. */
function frameOf(n: PaintNode, allocated: boolean, reachable: boolean): string {
  if (n.kind === "ascendancy-start") return "AscendancyStartNode";
  const state = allocated ? "Allocated" : reachable ? "CanAllocate" : "Unallocated";
  if (n.kind === "socket") return `JewelFrame${state}`;
  if (n.kind === "keystone") return `KeystoneFrame${state}`;
  if (n.ascendancy) return `AscendancyFrame${n.kind === "notable" ? "Notable" : "Normal"}${state}`;
  if (n.kind === "notable") return `NotableFrame${state}`;
  return `PSSkillFrame${allocated ? "Active" : reachable ? "Highlighted" : ""}`;
}

/** Draws the whole tree for the current view. No state: the same input draws the same picture. */
export function paintTree(ctx: CanvasRenderingContext2D, state: PaintState) {
  const { nodes, byId, view, size, dpr, allocated, matches, selectedId, hoveredId } = state;
  const { added, removed, previewAdd, previewCut, giving, tints, pointed } = state;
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

  const { art, locked } = state;
  /** Draws a picture with its middle on a point of the tree; false if there is none. */
  const picture = (sheet: string, name: string, x: number, y: number, on = sheet): boolean => {
    const at = art?.sprites[sheet]?.[name];
    const image = art?.sheets[on];
    if (!at || !image) return false;
    const [left, top, w, h] = at;
    const width = w * ART_SCALE * view.scale;
    const height = h * ART_SCALE * view.scale;
    ctx.drawImage(image, left, top, w, h, x - width / 2, y - height / 2, width, height);
    return true;
  };

  // The middle: the class or ascendancy picture in the ring of class starts.
  if (art) {
    const x = view.x;
    const y = view.y;
    if (state.portrait) picture(state.portrait.sheet, state.portrait.name, x, y);
    picture("group-background", "MainCircle", x, y);
    if (state.portrait) {
      // The lit ring is drawn for the start at the top, and turned to the class's own.
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(state.portrait.angle);
      picture("group-background", "MainCircleActive", 0, 0);
      ctx.restore();
    }
    // The pictures behind clusters, lit once something of the cluster is allocated.
    for (const n of nodes) {
      if (!n.effect || !inView(n)) continue;
      const lit = n.links.some((id) => allocated.has(id));
      ctx.globalAlpha = lit ? 1 : searching ? 0.15 : 0.35;
      picture("mastery-effect-active", n.effect, sx(n), sy(n));
    }
    ctx.globalAlpha = 1;
  }

  // Links, each drawn once, from the lower id: dim, next to what is allocated, on the way to the
  // hovered node, and lit (both ends allocated).
  const line = (a: PaintNode, b: PaintNode) => {
    ctx.moveTo(sx(a), sy(a));
    const curve = a.curves?.find(([to]) => to === b.id);
    if (!curve) return ctx.lineTo(sx(b), sy(b));
    const [, cx, cy] = curve;
    const from = Math.atan2(a.y - cy, a.x - cx);
    const to = Math.atan2(b.y - cy, b.x - cx);
    // The short way round.
    const turn = Math.atan2(Math.sin(to - from), Math.cos(to - from));
    const r = Math.hypot(a.x - cx, a.y - cy) * view.scale;
    ctx.arc(cx * view.scale + view.x, cy * view.scale + view.y, r, from, to, turn < 0);
  };
  const dim: [PaintNode, PaintNode][] = [];
  const near: [PaintNode, PaintNode][] = [];
  const way: [PaintNode, PaintNode][] = [];
  const lit: [PaintNode, PaintNode][] = [];
  for (const n of nodes) {
    if (n.hideLinks || n.kind === "mastery") continue;
    for (const to of n.links) {
      const other = byId.get(to);
      if (!other || other.hideLinks || other.kind === "mastery" || other.id < n.id) continue;
      if (!inView(n) && !inView(other)) continue;
      const has = Number(allocated.has(n.id)) + Number(allocated.has(other.id));
      const will = (id: number) => allocated.has(id) || previewAdd?.has(id);
      const list = has === 2 ? lit : will(n.id) && will(other.id) ? way : has === 1 ? near : dim;
      list.push([n, other]);
    }
  }
  for (const [list, colour, width, least] of [
    [dim, LINK, 8, 1],
    [near, NEAR, 10, 1.25],
    [way, GOLD, 14, 2],
    [lit, art ? LIT : GOLD, 16, 2.5],
  ] as const) {
    if (list.length === 0) continue;
    ctx.globalAlpha = searching && list !== lit ? 0.3 : 1;
    ctx.strokeStyle = colour;
    ctx.lineWidth = Math.max(width * view.scale, least);
    ctx.beginPath();
    for (const [from, to] of list) line(from, to);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Nodes, in three layers so that the ones that matter sit on top.
  const reachable = new Set<number>();
  for (const id of allocated) for (const to of byId.get(id)?.links ?? []) reachable.add(to);
  const plain: PaintNode[] = [];
  const mine: PaintNode[] = [];
  const found: PaintNode[] = [];
  for (const n of nodes) {
    if (!inView(n)) continue;
    // Only pictures: the mastery's own, and the ornament of a class start.
    if (art && (n.kind === "mastery" || n.classStart)) continue;
    if (matches?.has(n.id)) found.push(n);
    else if (allocated.has(n.id)) mine.push(n);
    else plain.push(n);
  }
  const radius = (n: PaintNode) => Math.max(SIZE[n.kind] * view.scale, MIN_PX);

  for (const [layer, fill, alpha] of [
    [plain, NODE, searching ? 0.3 : 1],
    [mine, GOLD, searching ? 0.5 : 1],
    [found.filter((n) => giving && !giving.has(n.id)), TEXT, 0.7],
    [found.filter((n) => !giving || giving.has(n.id)), TEXT, 1],
  ] as const) {
    ctx.globalAlpha = alpha;
    for (const n of layer) {
      const x = sx(n);
      const y = sy(n);
      const r = radius(n);
      const has = allocated.has(n.id);
      if (art && r > ART_FROM) {
        const icon = n.icon && `${sizeOf(n)}:${n.icon}`;
        if (icon) picture("skills", icon, x, y, has ? "skills" : "skills-disabled");
        if (picture("frame", frameOf(n, has, reachable.has(n.id)), x, y)) continue;
      }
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

  // Two rings around each match, the outer one a glow: seen from afar, and not by colour alone.
  // For a stat, the nodes that give it get wide golden rings, the rest only a thin one.
  for (const [width, alpha, grow, main] of [
    [1.5, 0.6, 4, false],
    [giving ? 14 : 8, giving ? 0.45 : 0.3, giving ? 9 : 7, true],
    [giving ? 3 : 2, 1, 5, true],
  ] as const) {
    ctx.strokeStyle = giving && main ? GIVES : MATCH;
    ctx.lineWidth = width;
    ctx.globalAlpha = alpha;
    for (const n of found) {
      if (tints || main !== (!giving || giving.has(n.id))) continue;
      ctx.beginPath();
      ctx.arc(sx(n), sy(n), radius(n) + grow, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  // One ring for each locked stat a node has, side by side: wide where the plan gets it.
  for (const n of tints ? found : []) {
    const gives = giving?.has(n.id) ?? false;
    tints?.get(n.id)?.forEach((colour, at) => {
      ctx.strokeStyle = colour;
      ctx.lineWidth = gives ? 4 : 1.5;
      ctx.globalAlpha = gives ? 1 : 0.75;
      ctx.beginPath();
      ctx.arc(sx(n), sy(n), radius(n) + 5 + at * (gives ? 6 : 3.5), 0, Math.PI * 2);
      ctx.stroke();
    });
  }
  // And the one pointed at, white and outside those, so that it shows on any node.
  ctx.strokeStyle = TEXT;
  ctx.globalAlpha = 1;
  for (const n of tints && pointed ? found : []) {
    if (!pointed?.has(n.id)) continue;
    const gives = giving?.has(n.id) ?? false;
    const inside = tints?.get(n.id)?.length ?? 0;
    ctx.lineWidth = gives ? 3.5 : 1.5;
    ctx.beginPath();
    ctx.arc(sx(n), sy(n), radius(n) + 5 + inside * (gives ? 6 : 3.5), 0, Math.PI * 2);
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

  // A red ring around each locked node, glowing so that it is seen from afar, and a small padlock
  // on its edge, so that it is told by shape and not by colour alone.
  for (const id of locked ?? []) {
    const n = byId.get(id);
    if (!n || !inView(n)) continue;
    const r = radius(n);
    const ring = Math.max(r + 4, 7);
    ctx.strokeStyle = SEAL;
    for (const [width, alpha] of [
      [14, 0.16],
      [8, 0.3],
      [2.5, 1],
    ] as const) {
      ctx.lineWidth = width;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(sx(n), sy(n), ring, 0, Math.PI * 2);
      ctx.stroke();
    }
    const high = Math.max(r * 0.8, LOCK_PX);
    const x = sx(n) + ring * 0.75;
    const top = sy(n) + ring * 0.75 - high * 0.5;
    if (state.padlock) {
      ctx.drawImage(state.padlock, x - high * 0.4, top, high * 0.8, high);
      continue;
    }
    const w = high * 0.6;
    const y = top + high * 0.45;
    ctx.lineWidth = Math.max(w * 0.18, 1.5);
    ctx.strokeStyle = TEXT;
    ctx.beginPath();
    ctx.arc(x, y - w * 0.3, w * 0.3, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.fillRect(x - w / 2, y - w * 0.3, w, w * 0.75);
    ctx.strokeRect(x - w / 2, y - w * 0.3, w, w * 0.75);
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
    // The game's frames are all round.
    shape(ctx, art ? "small" : n.kind, sx(n), sy(n), radius(n) + 4);
    ctx.stroke();
  }
}
