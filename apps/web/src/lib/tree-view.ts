/** The tree's viewport: where the world sits on the canvas. Pure maths, no drawing. */

/** A screen point is `world * scale + (x, y)`. */
export interface View {
  x: number;
  y: number;
  scale: number;
}
export interface Point {
  x: number;
  y: number;
}
export interface Size {
  width: number;
  height: number;
}
export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export const MIN_SCALE = 0.01;
export const MAX_SCALE = 2;
const clamp = (scale: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));

export const toScreen = (view: View, world: Point): Point => ({
  x: world.x * view.scale + view.x,
  y: world.y * view.scale + view.y,
});

export const toWorld = (view: View, screen: Point): Point => ({
  x: (screen.x - view.x) / view.scale,
  y: (screen.y - view.y) / view.scale,
});

/** Shows all of `bounds`, centred, with a margin in screen pixels. */
export function fitTo(bounds: Bounds, size: Size, margin = 24): View {
  const width = Math.max(bounds.maxX - bounds.minX, 1);
  const height = Math.max(bounds.maxY - bounds.minY, 1);
  const scale = clamp(
    Math.min((size.width - 2 * margin) / width, (size.height - 2 * margin) / height),
  );
  return {
    scale,
    x: size.width / 2 - ((bounds.minX + bounds.maxX) / 2) * scale,
    y: size.height / 2 - ((bounds.minY + bounds.maxY) / 2) * scale,
  };
}

/** Zooms by `factor` about a screen point, which stays where it is. */
export function zoomAt(view: View, point: Point, factor: number): View {
  const scale = clamp(view.scale * factor);
  const ratio = scale / view.scale;
  return {
    scale,
    x: point.x - (point.x - view.x) * ratio,
    y: point.y - (point.y - view.y) * ratio,
  };
}

export const panBy = (view: View, dx: number, dy: number): View => ({
  ...view,
  x: view.x + dx,
  y: view.y + dy,
});

/** Puts a world point in the middle of the screen, optionally at a new scale. */
export function centerOn(view: View, world: Point, size: Size, scale?: number): View {
  const next = scale === undefined ? view.scale : clamp(scale);
  return { scale: next, x: size.width / 2 - world.x * next, y: size.height / 2 - world.y * next };
}

/** The part of the world that is on screen. */
export function visibleBounds(view: View, size: Size): Bounds {
  const min = toWorld(view, { x: 0, y: 0 });
  const max = toWorld(view, { x: size.width, y: size.height });
  return { minX: min.x, minY: min.y, maxX: max.x, maxY: max.y };
}
