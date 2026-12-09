import { describe, expect, it } from "vitest";
import { cropOf } from "./poster";

describe("cropOf", () => {
  const viewport = { width: 1000, height: 500 };

  it("maps the view's rectangle onto the canvas pixels", () => {
    expect(
      cropOf(
        { left: 100, top: 50, width: 400, height: 200 },
        { width: 2000, height: 1000 },
        viewport,
      ),
    ).toEqual({ x: 200, y: 100, width: 800, height: 400 });
  });

  it("keeps the part of a view that is inside the canvas", () => {
    expect(
      cropOf(
        { left: -100, top: 400, width: 300, height: 300 },
        { width: 1000, height: 500 },
        viewport,
      ),
    ).toEqual({ x: 0, y: 400, width: 200, height: 100 });
  });

  it("is empty for a view wholly off screen", () => {
    const crop = cropOf(
      { left: 0, top: 900, width: 100, height: 100 },
      { width: 1000, height: 500 },
      viewport,
    );
    expect(crop.height).toBeLessThan(0);
  });
});
