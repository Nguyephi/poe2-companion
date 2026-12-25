import { describe, expect, it } from "vitest";
import {
  MAX_SCALE,
  MIN_SCALE,
  centerOn,
  fitTo,
  panBy,
  toScreen,
  toWorld,
  visibleBounds,
  zoomAt,
} from "./tree-view";

const size = { width: 800, height: 600 };
const bounds = { minX: -1000, minY: -500, maxX: 1000, maxY: 500 };

describe("tree view", () => {
  it("converts between world and screen and back", () => {
    const view = { x: 120, y: -40, scale: 0.5 };
    const screen = toScreen(view, { x: 300, y: 80 });
    expect(screen).toEqual({ x: 270, y: 0 });
    expect(toWorld(view, screen)).toEqual({ x: 300, y: 80 });
  });

  it("fits the bounds inside the screen, centred, with a margin", () => {
    const view = fitTo(bounds, size);
    const corner = toScreen(view, { x: bounds.minX, y: bounds.minY });
    const far = toScreen(view, { x: bounds.maxX, y: bounds.maxY });

    expect(corner.x).toBeGreaterThan(0);
    expect(corner.y).toBeGreaterThan(0);
    expect(far.x).toBeLessThan(size.width);
    expect(far.y).toBeLessThan(size.height);
    expect(toScreen(view, { x: 0, y: 0 })).toEqual({ x: 400, y: 300 });
  });

  it("keeps the point under the cursor fixed while zooming", () => {
    const view = { x: 50, y: 20, scale: 0.2 };
    const cursor = { x: 333, y: 222 };
    const before = toWorld(view, cursor);

    const zoomed = zoomAt(view, cursor, 1.5);

    expect(zoomed.scale).toBeCloseTo(0.3);
    const after = toWorld(zoomed, cursor);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
  });

  it("never zooms past its limits", () => {
    const view = { x: 0, y: 0, scale: 1 };
    expect(zoomAt(view, { x: 0, y: 0 }, 1e9).scale).toBe(MAX_SCALE);
    expect(zoomAt(view, { x: 0, y: 0 }, 1e-9).scale).toBe(MIN_SCALE);
  });

  it("pans by a screen distance", () => {
    expect(panBy({ x: 10, y: 10, scale: 2 }, 5, -5)).toEqual({ x: 15, y: 5, scale: 2 });
  });

  it("centres on a world point, keeping or setting the scale", () => {
    const view = centerOn({ x: 0, y: 0, scale: 0.1 }, { x: 700, y: -300 }, size);
    expect(toScreen(view, { x: 700, y: -300 })).toEqual({ x: 400, y: 300 });
    expect(view.scale).toBe(0.1);
    expect(centerOn({ x: 0, y: 0, scale: 0.1 }, { x: 0, y: 0 }, size, 0.7).scale).toBe(0.7);
  });

  it("says which part of the world is on screen", () => {
    const view = { x: 400, y: 300, scale: 1 };
    expect(visibleBounds(view, size)).toEqual({ minX: -400, minY: -300, maxX: 400, maxY: 300 });
  });
});
