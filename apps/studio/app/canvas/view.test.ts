import { describe, expect, it } from "vitest";
import {
  fitView,
  MAX_ZOOM,
  MIN_ZOOM,
  panBy,
  stepZoom,
  toPage,
  wheelZoom,
  zoomAt,
  type View,
} from "./view";

const view: View = { x: 120, y: 112, z: 0.8 };

describe("zoom", () => {
  it("keeps the point under the pointer still", () => {
    const pointer = { x: 700, y: 400 };
    const before = toPage(view, pointer);
    for (const next of [zoomAt(view, 1.3, pointer), wheelZoom(view, -240, pointer)]) {
      const after = toPage(next, pointer);
      expect(after.x).toBeCloseTo(before.x, 6);
      expect(after.y).toBeCloseTo(before.y, 6);
    }
  });

  it("stops at 25% and 200%", () => {
    expect(zoomAt(view, 0.01, { x: 0, y: 0 }).z).toBe(MIN_ZOOM);
    expect(zoomAt(view, 9, { x: 0, y: 0 }).z).toBe(MAX_ZOOM);
    expect(wheelZoom({ x: 0, y: 0, z: 2 }, -500, { x: 5, y: 5 }).z).toBe(2);
    expect(wheelZoom({ x: 0, y: 0, z: 0.25 }, 500, { x: 5, y: 5 }).z).toBe(0.25);
    expect(MIN_ZOOM).toBe(0.25);
    expect(MAX_ZOOM).toBe(2);
  });

  it("steps by 10%, from a zoom between two steps to the next one", () => {
    const centre = { x: 400, y: 300 };
    expect(stepZoom(view, 1, centre).z).toBeCloseTo(0.9, 9);
    expect(stepZoom(view, -1, centre).z).toBeCloseTo(0.7, 9);
    expect(stepZoom({ ...view, z: 0.83 }, 1, centre).z).toBeCloseTo(0.9, 9);
    expect(stepZoom({ ...view, z: 0.83 }, -1, centre).z).toBeCloseTo(0.8, 9);
    expect(stepZoom({ ...view, z: 0.3 }, -1, centre).z).toBe(MIN_ZOOM);
    expect(stepZoom({ ...view, z: 1.95 }, 1, centre).z).toBe(MAX_ZOOM);
  });
});

describe("pan and fit", () => {
  it("moves the page with the pointer", () => {
    expect(panBy(view, 10, -4)).toEqual({ x: 130, y: 108, z: 0.8 });
  });

  it("fits a 960 px page at 80% on a 1440 px screen, right of the pages panel and 112 px from the top", () => {
    const fitted = fitView({ w: 1440, h: 900 }, 960);
    expect(fitted.z).toBeCloseTo(0.8, 9);
    expect(fitted.x).toBeCloseTo(456, 6);
    expect(fitted.y).toBe(112);
  });

  it("fits a modal in height as well, and no larger than 100%", () => {
    const screen = { w: 1440, h: 900 };
    expect(fitView(screen, 480, { h: 336, max: 1 }).z).toBe(1);
    expect(fitView(screen, 480, { h: 1200, max: 1 }).z).toBeCloseTo(0.5, 9);
    // The same width without a height limit would be fitted much larger.
    expect(fitView(screen, 480).z).toBeCloseTo(1.6, 9);
  });

  it("never fits outside the zoom range", () => {
    expect(fitView({ w: 300, h: 600 }, 960).z).toBe(MIN_ZOOM);
    expect(fitView({ w: 9000, h: 900 }, 960).z).toBe(MAX_ZOOM);
  });
});
