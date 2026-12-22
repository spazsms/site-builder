import { ShapeSchema } from "@site-builder/schema";
import { describe, expect, it } from "vitest";
import { TEMPLATES, templateShapes } from "./templates";

type Box = { x: number; y: number; w: number; h: number };
const inside = (box: Box, w: number, h: number) =>
  box.x >= 0 && box.y >= 0 && box.x + box.w <= w && box.y + box.h <= h;
const overlap = (a: Box, b: Box) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe.each(TEMPLATES)("template $name", ({ id }) => {
  it.each([390, 744, 960, 1440])("is valid on a %i px page, with nothing out of place", (width) => {
    let n = 0;
    const shapes = templateShapes(id, width, () => `t${n++}`);
    for (const shape of shapes) {
      ShapeSchema.parse(shape);
      expect(shape.items.length).toBeGreaterThan(0);
      expect(shape.x).toBeGreaterThanOrEqual(0);
      expect(shape.x + shape.w).toBeLessThanOrEqual(width);
      for (const item of shape.items) expect(inside(item, shape.w, shape.h)).toBe(true);
      for (const other of shape.items) {
        if (other !== shape.items[0]) expect(overlap(shape.items[0]!, other)).toBe(false);
      }
    }
    shapes.forEach((a, i) => {
      for (const b of shapes.slice(i + 1)) expect(overlap(a, b)).toBe(false);
    });
    const ids = shapes.flatMap((shape) => [shape.id, ...shape.items.map((item) => item.id)]);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
