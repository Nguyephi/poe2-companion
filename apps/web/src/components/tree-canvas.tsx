"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { buildIndex } from "@/lib/tree-index";
import { SIZE, paintTree, type PaintNode } from "@/lib/tree-paint";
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
  /** Shown beside the pointer while it is over a node. */
  tooltip?: React.ReactNode;
  /** Controls that sit in the middle of the tree, with their bottom edge at this world height. */
  centre?: { y: number; content: React.ReactNode };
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
/** Close enough that the controls in the middle fit between the ascendancy and the class starts. */
const START_SCALE = 0.17;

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

    const placeCentre = () => {
      const box = overlay.current;
      if (!box) return;
      const at = toScreen(view.current, { x: 0, y: latest.current.centre?.y ?? 0 });
      // It moves with the tree and may leave the map: held at the edge it would cover nodes.
      box.style.transform = `translate(${at.x}px, ${at.y - 12}px) translate(-50%, -100%)`;
    };

    const draw = () => {
      scheduled = false;
      placeCentre();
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
        aria-label="Passive tree map. Drag to move, scroll or press plus and minus to zoom, arrow keys to move. Use the search to find nodes."
        className="block h-[65vh] min-h-[420px] w-full cursor-grab touch-none border border-line bg-background active:cursor-grabbing"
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
          else return;
          event.preventDefault();
        }}
      />
      {props.centre && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div ref={overlay} className="pointer-events-auto absolute top-0 left-0">
            {props.centre.content}
          </div>
        </div>
      )}
      {tip && props.tooltip && (
        <div
          ref={tipBox}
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
