"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useId } from "react";
import { buildIndex } from "@/lib/tree-index";
import type { TreeArt } from "@/lib/tree-art";
import { SIZE, paintTree, type PaintNode, type PaintState } from "@/lib/tree-paint";
import {
  centerOn,
  fitTo,
  panBy,
  toScreen,
  toWorld,
  zoomAt,
  type Bounds,
  type Point,
  type Size,
  type View,
} from "@/lib/tree-view";

interface Props {
  nodes: readonly PaintNode[];
  bounds: Bounds;
  allocated: ReadonlySet<number>;
  /** The ids a search matched; null when nothing is being searched. */
  matches: ReadonlySet<number> | null;
  /** Of the matches, the allocated nodes a stat comes from. */
  giving?: ReadonlySet<number>;
  /** The colours of the locked stats each node has. */
  tints?: ReadonlyMap<number, readonly string[]>;
  /** While stats are locked: the nodes of another one that is pointed at. */
  pointed?: ReadonlySet<number>;
  selectedId: number | null;
  hoveredId: number | null;
  added?: ReadonlySet<number>;
  removed?: ReadonlySet<number>;
  previewAdd?: ReadonlySet<number>;
  previewCut?: ReadonlySet<number>;
  locked?: ReadonlySet<number>;
  art?: TreeArt | null;
  portrait?: PaintState["portrait"];
  /** Centre the map on this node. A new `seq` centres again on the same node. */
  focus: { id: number; seq: number } | null;
  /** Show all of these nodes at once. A new `seq` shows them again. */
  frame?: { ids: readonly number[]; seq: number } | null;
  /** Where to look first, such as the character's class start; the whole tree if null. */
  start: Point | null;
  /** Shown beside the pointer while it is over a node, and beside a node that was picked. */
  tooltip?: React.ReactNode;
  /** Controls in the middle of the tree, or at the map's corner once the middle has its picture. */
  controls?: { place: "middle" | "corner"; content: React.ReactNode };
  /** Anything else to lay over the map. */
  children?: React.ReactNode;
  onHover(id: number | null): void;
  /** A click, or Enter on the node that is selected. */
  onSelect(id: number | null): void;
  /** A right click on a node. */
  onLock?(id: number): void;
}

const DEFAULT_SIZE: Size = { width: 800, height: 600 };
const PAN_STEP = 80;
/** A press that moves less than this many pixels is a click, not a drag. */
const DRAG_SLOP = 4;
/** How close the pointer must be to a node, in pixels. */
const HIT_PX = 14;
const FOCUS_SCALE = 0.35;
/** Close enough to read the ascendancy, with the first clusters around it. */
const START_SCALE = 0.17;

const MAP_BUTTON = "h-8 w-8 border border-line bg-surface/90 text-gold hover:border-gold";

/** The tree as one canvas: pan by dragging, zoom with the wheel, the buttons or + and -. */
export function TreeCanvas(props: Props) {
  const { nodes, bounds } = props;
  const canvas = useRef<HTMLCanvasElement>(null);
  const tipId = useId();
  const view = useRef<View>({ x: 0, y: 0, scale: 0.02 });
  const size = useRef<Size>(DEFAULT_SIZE);
  /** The ratio the canvas was sized for: drawing must use the same one. */
  const ratio = useRef(1);
  const latest = useRef(props);
  const paint = useRef<() => void>(() => undefined);
  /** Our own picture of a padlock, once it has loaded. */
  const padlock = useRef<HTMLImageElement | null>(null);
  useEffect(() => {
    const picture = new Image();
    picture.onload = () => {
      padlock.current = picture;
      paint.current();
    };
    picture.src = "/art/padlock.webp";
    return () => {
      picture.onload = null;
    };
  }, []);
  const overlay = useRef<HTMLDivElement>(null);
  /** The view is set once; choosing another ascendancy must not move the map. */
  const placed = useRef(false);
  /** Where the pointer is over a node, with the map's size then, to keep the box on the map. */
  const [tip, setTip] = useState<(Point & Size) | null>(null);
  const tipBox = useRef<HTMLDivElement>(null);
  // Beside the pointer, and as high up as it takes to stay on the map: its height is only known
  // once drawn, and it changes with what the node says.
  useLayoutEffect(() => {
    const box = tipBox.current;
    if (!box || !tip) return;
    const top = Math.min(tip.y - 24, tip.height - box.offsetHeight);
    box.style.top = `${Math.max(0, top)}px`;
  });
  const byId = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes]);
  const index = useMemo(
    // Masteries and class starts are ornaments: there is nothing to read or click.
    () =>
      buildIndex(
        nodes
          .filter((node) => node.kind !== "mastery" && !node.classStart)
          .map((node) => ({ ...node, reach: SIZE[node.kind] })),
      ),
    [nodes],
  );
  const latestIndex = useRef(index);

  // Everything the pointer handlers and the painter read, kept current after each render.
  useEffect(() => {
    latest.current = props;
    latestIndex.current = index;
    paint.current();
  });

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    let frame = 0;
    let scheduled = false;

    const placeCentre = () => {
      const box = overlay.current;
      if (!box) return;
      const at = toScreen(view.current, { x: 0, y: 0 });
      // In the middle it moves with the tree and may leave the map.
      box.style.transform =
        latest.current.controls?.place === "middle"
          ? `translate(${at.x}px, ${at.y}px) translate(-50%, -50%)`
          : "translate(8px, 8px)";
    };

    const draw = () => {
      scheduled = false;
      placeCentre();
      const context = element.getContext("2d");
      if (!context) return;
      const { allocated, matches, giving, tints, pointed, selectedId, hoveredId } = latest.current;
      const { added, removed, previewAdd, previewCut, locked, art, portrait } = latest.current;
      paintTree(context, {
        nodes,
        byId,
        view: view.current,
        size: size.current,
        dpr: ratio.current,
        allocated,
        matches,
        giving,
        tints,
        pointed,
        selectedId,
        hoveredId,
        added,
        removed,
        previewAdd,
        previewCut,
        locked,
        padlock: padlock.current,
        art,
        portrait,
      });
    };
    paint.current = () => {
      if (scheduled) return;
      scheduled = true;
      frame = requestAnimationFrame(draw);
    };

    const resize = () => {
      const width = element.clientWidth || DEFAULT_SIZE.width;
      const height = element.clientHeight || DEFAULT_SIZE.height;
      const dpr = window.devicePixelRatio || 1;
      size.current = { width, height };
      ratio.current = dpr;
      element.width = Math.round(width * dpr);
      element.height = Math.round(height * dpr);
      if (!placed.current) {
        placed.current = true;
        const { start } = latest.current;
        view.current = start
          ? centerOn(view.current, start, size.current, START_SCALE)
          : fitTo(bounds, size.current);
      }
      paint.current();
    };
    resize();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(resize);
    observer?.observe(element);

    // React's wheel handler is passive, and a page must not scroll while the map zooms.
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      const point = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      view.current = zoomAt(view.current, point, Math.exp(-event.deltaY * 0.0015));
      setTip(null);
      latest.current.onHover(null);
      paint.current();
    };
    element.addEventListener("wheel", wheel, { passive: false });

    return () => {
      observer?.disconnect();
      element.removeEventListener("wheel", wheel);
      if (scheduled) cancelAnimationFrame(frame);
      paint.current = () => undefined;
    };
  }, [nodes, byId, bounds]);

  const { focus } = props;
  /** A pick is answered once: a new layout must not take the map back to it. */
  const focused = useRef(0);
  useEffect(() => {
    const node = focus && byId.get(focus.id);
    if (!node || focused.current === focus.seq) return;
    focused.current = focus.seq;
    view.current = centerOn(
      view.current,
      node,
      size.current,
      Math.max(view.current.scale, FOCUS_SCALE),
    );
    paint.current();
    // Read it out beside the node, as if the pointer were there.
    const { width, height } = size.current;
    const frame = requestAnimationFrame(() => {
      setTip({ x: width / 2, y: height / 2, width, height });
      latest.current.onHover(node.id);
    });
    return () => cancelAnimationFrame(frame);
  }, [focus, byId]);

  const { frame: framing } = props;
  const framed = useRef(0);
  useEffect(() => {
    if (!framing || framed.current === framing.seq) return;
    framed.current = framing.seq;
    const all = framing.ids.flatMap((id) => byId.get(id) ?? []);
    if (all.length === 0) return;
    const xs = all.map((node) => node.x);
    const ys = all.map((node) => node.y);
    // With room around them, so that one node is not zoomed in on as far as it goes.
    const room = 900;
    view.current = fitTo(
      {
        minX: Math.min(...xs) - room,
        maxX: Math.max(...xs) + room,
        minY: Math.min(...ys) - room,
        maxY: Math.max(...ys) + room,
      },
      size.current,
    );
    paint.current();
    // The box of a node that was picked before belongs to another place.
    const frame = requestAnimationFrame(() => {
      setTip(null);
      latest.current.onHover(null);
    });
    return () => cancelAnimationFrame(frame);
  }, [framing, byId]);

  const press = useRef<{ id: number; from: Point; last: Point; moved: boolean } | null>(null);
  const at = (event: React.MouseEvent): Point => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };
  const nodeAt = (screen: Point) => {
    const world = toWorld(view.current, screen);
    return latestIndex.current.nearest(world.x, world.y, HIT_PX / view.current.scale);
  };

  /** The map moved under a still pointer, so the box no longer belongs to what is there. */
  const dropTip = () => {
    setTip(null);
    latest.current.onHover(null);
  };
  const zoom = (factor: number) => {
    dropTip();
    const { width, height } = size.current;
    view.current = zoomAt(view.current, { x: width / 2, y: height / 2 }, factor);
    paint.current();
  };
  const reset = () => {
    dropTip();
    const { start } = latest.current;
    view.current = start
      ? centerOn(view.current, start, size.current, START_SCALE)
      : fitTo(bounds, size.current);
    paint.current();
  };
  const pan = (dx: number, dy: number) => {
    dropTip();
    view.current = panBy(view.current, dx, dy);
    paint.current();
  };

  return (
    <div className="relative">
      <canvas
        ref={canvas}
        tabIndex={0}
        role="application"
        aria-describedby={tip && props.tooltip ? tipId : undefined}
        aria-label="Passive tree map. Drag or use the arrow keys to move, scroll or press plus and minus to zoom. Use the search to find a node, then Enter to allocate or remove it and L to lock it."
        className="block h-[var(--map-height)] min-h-[480px] w-full cursor-grab touch-none border border-line bg-[#0c1119] active:cursor-grabbing"
        onContextMenu={(event) => {
          const id = nodeAt(at(event));
          if (id === null || !props.onLock) return;
          event.preventDefault();
          props.onLock(id);
        }}
        onPointerDown={(event) => {
          // Only the main button, and only one finger: the rest would pan erratically.
          if (event.button !== 0 || press.current) return;
          event.currentTarget.setPointerCapture?.(event.pointerId);
          const point = at(event);
          press.current = { id: event.pointerId, from: point, last: point, moved: false };
        }}
        onPointerMove={(event) => {
          const point = at(event);
          const drag = press.current;
          if (!drag) {
            const id = nodeAt(point);
            setTip(id === null ? null : { ...point, ...size.current });
            return props.onHover(id);
          }
          if (drag.id !== event.pointerId) return;
          if (Math.hypot(point.x - drag.from.x, point.y - drag.from.y) > DRAG_SLOP) {
            drag.moved = true;
          }
          if (drag.moved) {
            setTip(null);
            pan(point.x - drag.last.x, point.y - drag.last.y);
          }
          drag.last = point;
        }}
        onPointerUp={(event) => {
          const drag = press.current;
          if (!drag || drag.id !== event.pointerId) return;
          press.current = null;
          if (!drag.moved) props.onSelect(nodeAt(at(event)));
        }}
        onPointerCancel={() => (press.current = null)}
        onPointerLeave={() => {
          setTip(null);
          props.onHover(null);
        }}
        onKeyDown={(event) => {
          // The browser's own shortcuts, such as Ctrl and plus to zoom the page, are not ours.
          if (event.ctrlKey || event.metaKey || event.altKey) return;
          const moves: Record<string, [number, number]> = {
            ArrowLeft: [PAN_STEP, 0],
            ArrowRight: [-PAN_STEP, 0],
            ArrowUp: [0, PAN_STEP],
            ArrowDown: [0, -PAN_STEP],
          };
          const move = moves[event.key];
          if (move) pan(...move);
          else if (event.key === "+" || event.key === "=") zoom(1.25);
          else if (event.key === "-") zoom(0.8);
          else if (event.key === "0") reset();
          else if (event.key === "Enter" && props.selectedId !== null) {
            props.onSelect(props.selectedId);
          } else return;
          event.preventDefault();
        }}
      />
      {props.controls && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div ref={overlay} className="pointer-events-auto absolute top-0 left-0">
            {props.controls.content}
          </div>
        </div>
      )}
      {tip && props.tooltip && (
        <div
          ref={tipBox}
          id={tipId}
          role="tooltip"
          className="pointer-events-none absolute z-10 w-72 max-w-[80%] border border-gold bg-surface p-3 text-sm shadow-lg"
          style={{
            left: tip.x > tip.width / 2 ? undefined : tip.x + 18,
            right: tip.x > tip.width / 2 ? tip.width - tip.x + 18 : undefined,
          }}
        >
          {props.tooltip}
        </div>
      )}
      <div className="absolute top-2 right-2 flex flex-col gap-1">
        <button
          type="button"
          aria-label="Zoom in"
          title="Zoom in"
          className={MAP_BUTTON}
          onClick={() => zoom(1.4)}
        >
          +
        </button>
        <button
          type="button"
          aria-label="Zoom out"
          title="Zoom out"
          className={MAP_BUTTON}
          onClick={() => zoom(1 / 1.4)}
        >
          −
        </button>
        <button
          type="button"
          aria-label="Reset view"
          title="Reset view"
          className={MAP_BUTTON}
          onClick={reset}
        >
          ⌂
        </button>
      </div>
      {props.children}
    </div>
  );
}
