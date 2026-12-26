"use client";

import { useEffect, useMemo, useRef } from "react";
import { buildIndex } from "@/lib/tree-index";
import { SIZE, paintTree, type PaintNode } from "@/lib/tree-paint";
import {
  centerOn,
  fitTo,
  panBy,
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
  selectedId: number | null;
  hoveredId: number | null;
  added?: ReadonlySet<number>;
  removed?: ReadonlySet<number>;
  previewAdd?: ReadonlySet<number>;
  previewCut?: ReadonlySet<number>;
  pinned?: ReadonlySet<number>;
  /** Centre the map on this node. A new `seq` centres again on the same node. */
  focus: { id: number; seq: number } | null;
  /** Where to look first, such as the character's class start; the whole tree if null. */
  start: Point | null;
  onHover(id: number | null): void;
  onSelect(id: number | null): void;
}

const DEFAULT_SIZE: Size = { width: 800, height: 600 };
const PAN_STEP = 80;
/** A press that moves less than this many pixels is a click, not a drag. */
const DRAG_SLOP = 4;
/** How close the pointer must be to a node, in pixels. */
const HIT_PX = 14;
const FOCUS_SCALE = 0.35;
const START_SCALE = 0.12;

/** The tree as one canvas: pan by dragging, zoom with the wheel, the buttons or + and -. */
export function TreeCanvas(props: Props) {
  const { nodes, bounds } = props;
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<View>({ x: 0, y: 0, scale: 0.02 });
  const size = useRef<Size>(DEFAULT_SIZE);
  /** The ratio the canvas was sized for: drawing must use the same one. */
  const ratio = useRef(1);
  const latest = useRef(props);
  const paint = useRef<() => void>(() => undefined);
  const byId = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes]);
  const index = useMemo(
    () => buildIndex(nodes.map((node) => ({ ...node, reach: SIZE[node.kind] }))),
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
    let first = true;

    const draw = () => {
      scheduled = false;
      const context = element.getContext("2d");
      if (!context) return;
      const { allocated, matches, selectedId, hoveredId } = latest.current;
      const { added, removed, previewAdd, previewCut, pinned } = latest.current;
      paintTree(context, {
        nodes,
        byId,
        view: view.current,
        size: size.current,
        dpr: ratio.current,
        allocated,
        matches,
        selectedId,
        hoveredId,
        added,
        removed,
        previewAdd,
        previewCut,
        pinned,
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
      if (first) {
        first = false;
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
  useEffect(() => {
    const node = focus && byId.get(focus.id);
    if (!node) return;
    view.current = centerOn(
      view.current,
      node,
      size.current,
      Math.max(view.current.scale, FOCUS_SCALE),
    );
    paint.current();
  }, [focus, byId]);

  const press = useRef<{ id: number; from: Point; last: Point; moved: boolean } | null>(null);
  const at = (event: React.PointerEvent): Point => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };
  const nodeAt = (screen: Point) => {
    const world = toWorld(view.current, screen);
    return latestIndex.current.nearest(world.x, world.y, HIT_PX / view.current.scale);
  };

  const zoom = (factor: number) => {
    const { width, height } = size.current;
    view.current = zoomAt(view.current, { x: width / 2, y: height / 2 }, factor);
    paint.current();
  };
  const reset = () => {
    const { start } = latest.current;
    view.current = start
      ? centerOn(view.current, start, size.current, START_SCALE)
      : fitTo(bounds, size.current);
    paint.current();
  };
  const pan = (dx: number, dy: number) => {
    view.current = panBy(view.current, dx, dy);
    paint.current();
  };

  return (
    <div className="relative">
      <canvas
        ref={canvas}
        tabIndex={0}
        role="application"
        aria-label="Passive tree map. Drag to move, scroll or press plus and minus to zoom, arrow keys to move. Use the search to find nodes."
        className="block h-[70vh] w-full cursor-grab touch-none border border-line bg-background active:cursor-grabbing"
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
          if (!drag) return props.onHover(nodeAt(point));
          if (drag.id !== event.pointerId) return;
          if (Math.hypot(point.x - drag.from.x, point.y - drag.from.y) > DRAG_SLOP) {
            drag.moved = true;
          }
          if (drag.moved) pan(point.x - drag.last.x, point.y - drag.last.y);
          drag.last = point;
        }}
        onPointerUp={(event) => {
          const drag = press.current;
          if (!drag || drag.id !== event.pointerId) return;
          press.current = null;
          if (!drag.moved) props.onSelect(nodeAt(at(event)));
        }}
        onPointerCancel={() => (press.current = null)}
        onPointerLeave={() => props.onHover(null)}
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
          else return;
          event.preventDefault();
        }}
      />
      <div className="absolute top-2 right-2 flex flex-col gap-1">
        <button type="button" className="btn btn-quiet" onClick={() => zoom(1.4)}>
          Zoom in
        </button>
        <button type="button" className="btn btn-quiet" onClick={() => zoom(1 / 1.4)}>
          Zoom out
        </button>
        <button type="button" className="btn btn-quiet" onClick={reset}>
          Reset view
        </button>
      </div>
    </div>
  );
}
