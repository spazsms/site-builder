import { describe, expect, it } from "vitest";
import { canvasSite, shape as makeShape } from "../../../../packages/schema/testing/canvas";
import {
  addShape,
  drawnShape,
  freeShape,
  nudge,
  removeShape,
  reorderShape,
  setPinned,
  shapeAt,
  templateBox,
  uniqueName,
} from "./shapes";

const at = (x: number, y: number) => ({ x, y });

describe("drawing a shape", () => {
  it("places 360×216 for a 40 px drag, and 240×240 for a sphere", () => {
    expect(drawnShape("rect", at(480, 240), at(520, 240), true)).toMatchObject({ w: 360, h: 216 });
    expect(drawnShape("rect", at(480, 240), at(480, 270), true)).toMatchObject({ w: 360, h: 216 });
    expect(drawnShape("sphere", at(480, 240), at(500, 250), true)).toMatchObject({
      w: 240,
      h: 240,
    });
  });

  it("puts the default size's top left where the drag began, on the grid", () => {
    expect(drawnShape("rect", at(490, 245), at(500, 250), true)).toMatchObject({ x: 480, y: 240 });
  });

  it("keeps a drag of 72 px or more, snapped to the 24 px grid", () => {
    expect(drawnShape("rect", at(100, 100), at(412, 301), true)).toEqual({
      x: 96,
      y: 96,
      w: 312,
      h: 216,
    });
    // Dragged up and to the left, the shape still starts at its top left corner.
    expect(drawnShape("rect", at(412, 301), at(100, 100), true)).toEqual({
      x: 96,
      y: 96,
      w: 312,
      h: 216,
    });
  });

  it("never draws under 96 px, and keeps a sphere round", () => {
    expect(drawnShape("rect", at(96, 96), at(168, 168), true)).toMatchObject({ w: 96, h: 96 });
    const sphere = drawnShape("sphere", at(96, 96), at(480, 240), true);
    expect(sphere.w).toBe(sphere.h);
    expect(sphere).toMatchObject({ w: 384 });
  });

  it("uses whole pixels with snap off", () => {
    expect(drawnShape("rect", at(101, 99), at(413, 301), false)).toEqual({
      x: 101,
      y: 99,
      w: 312,
      h: 202,
    });
  });
});

describe("a free form", () => {
  const circle = Array.from({ length: 60 }, (_, i) => {
    const t = (i / 60) * Math.PI * 2;
    return at(600 + Math.cos(t) * 150, 400 + Math.sin(t) * 100);
  });

  it("fits its outline in its box, as 0 to 1", () => {
    const free = freeShape(circle, at(600, 400), true);
    expect(free.points.length).toBeGreaterThanOrEqual(3);
    expect(free.points.length).toBeLessThanOrEqual(200);
    for (const [x, y] of free.points) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(1);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(1);
    }
    expect(free.w).toBeGreaterThanOrEqual(96);
    expect(free.h).toBeGreaterThanOrEqual(96);
  });

  it("falls back to a default blob when the stroke was too short to be a shape", () => {
    const free = freeShape([at(600, 400), at(604, 402)], at(600, 400), true);
    expect(free).toMatchObject({ w: 360, h: 216 });
    expect(free.points.length).toBeGreaterThanOrEqual(3);
  });
});

describe("hit testing", () => {
  it("finds the shape on top, floating ones above pinned ones", () => {
    const doc = canvasSite();
    const frame = doc.pages[0]!.canvas!;
    frame.shapes = [
      makeShape("under", [], { x: 0, y: 0, w: 480, h: 480 }),
      makeShape("over", [], { x: 240, y: 240, w: 480, h: 480 }),
      makeShape("float", [], { x: 0, y: 0, w: 480, h: 480, pinned: false }),
    ];
    expect(shapeAt(frame, at(300, 300))?.id).toBe("float");
    expect(shapeAt(frame, at(600, 600))?.id).toBe("over");
    expect(shapeAt(frame, at(900, 900))).toBeNull();
  });

  it("does not hit the corner of a sphere", () => {
    const doc = canvasSite();
    const frame = doc.pages[0]!.canvas!;
    frame.shapes = [makeShape("ball", [], { type: "sphere", x: 0, y: 0, w: 240, h: 240 })];
    expect(shapeAt(frame, at(120, 120))?.id).toBe("ball");
    expect(shapeAt(frame, at(10, 10))).toBeNull();
  });
});

describe("keys", () => {
  const box = makeShape("box", [], { x: 240, y: 240, w: 360, h: 216 });

  it("moves by 24 px, or by 1 px with snap off", () => {
    expect(nudge(box, "ArrowRight", false, true)).toMatchObject({ x: 264, y: 240 });
    expect(nudge(box, "ArrowUp", false, true)).toMatchObject({ x: 240, y: 216 });
    expect(nudge({ ...box, x: 241 }, "ArrowLeft", false, false)).toMatchObject({ x: 240 });
  });

  it("resizes with Shift, and stops at 96 px", () => {
    expect(nudge(box, "ArrowRight", true, true)).toMatchObject({ x: 240, w: 384, h: 216 });
    expect(nudge(box, "ArrowDown", true, true)).toMatchObject({ w: 360, h: 240 });
    expect(nudge({ ...box, w: 96 }, "ArrowLeft", true, true)).toMatchObject({ w: 96 });
  });

  it("keeps a sphere round", () => {
    const ball = makeShape("ball", [], { type: "sphere", x: 0, y: 0, w: 240, h: 240 });
    const wider = nudge(ball, "ArrowRight", true, true);
    expect(wider.w).toBe(wider.h);
    expect(wider.w).toBe(264);
  });

  it("ignores other keys", () => {
    expect(nudge(box, "a", false, true)).toBe(box);
  });
});

describe("editing the document", () => {
  const page = () => {
    const doc = canvasSite();
    return { doc, id: doc.pages[0]!.id, shapes: () => doc.pages[0]!.canvas!.shapes };
  };

  it("adds, pins and removes a shape", () => {
    const { doc, id, shapes } = page();
    const count = shapes().length;
    addShape(doc, id, makeShape("new", []));
    expect(shapes()).toHaveLength(count + 1);
    expect(shapes().at(-1)!.id).toBe("new");
    setPinned(doc, id, "new", false);
    expect(shapes().at(-1)!.pinned).toBe(false);
    removeShape(doc, id, "new");
    expect(shapes()).toHaveLength(count);
  });

  it("reorders, which is the paint order", () => {
    const { doc, id, shapes } = page();
    addShape(doc, id, makeShape("a", []));
    addShape(doc, id, makeShape("b", []));
    const last = shapes().length - 1;
    reorderShape(doc, id, last, last - 1);
    expect(
      shapes()
        .map((s) => s.id)
        .slice(-2),
    ).toEqual(["b", "a"]);
    reorderShape(doc, id, 0, 999);
    expect(
      shapes()
        .map((s) => s.id)
        .slice(-2),
    ).toEqual(["b", "a"]);
  });

  it("names a new shape after its kind, and numbers a second one", () => {
    const frame = page().doc.pages[0]!.canvas!;
    frame.shapes = [makeShape("one", [], { name: "Rectangle" })];
    expect(uniqueName(frame, "Rectangle")).toBe("Rectangle 2");
    expect(uniqueName(frame, "Sphere")).toBe("Sphere");
  });
});

describe("placing a size template", () => {
  const page = { w: 960, h: 1200 };
  const square = { w: 288, h: 288 };

  it("centres it on the pointer, on the grid", () => {
    expect(templateBox(page, false, at(480, 600), square, true)).toEqual({
      x: 336,
      y: 456,
      w: 288,
      h: 288,
    });
  });

  it("keeps it inside the 24 px margins while the pointer is over the page", () => {
    expect(templateBox(page, false, at(900, 100), square, true)).toMatchObject({ x: 648, y: 24 });
    expect(templateBox(page, false, at(10, 10), square, true)).toMatchObject({ x: 24, y: 24 });
  });

  it("does not move it when the pointer is off the page", () => {
    expect(templateBox(page, false, at(1500, 100), square, true)).toMatchObject({
      x: 1368,
      y: -48,
    });
  });

  it("keeps it inside a modal's height too, but a page grows down", () => {
    const modal = { w: 480, h: 360 };
    expect(templateBox(modal, true, at(240, 340), { w: 288, h: 240 }, true)).toMatchObject({
      x: 96,
      y: 120,
    });
    expect(templateBox(page, false, at(480, 5000), square, true)).toMatchObject({ y: 4848 });
  });
});
