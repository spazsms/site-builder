import { shape } from "@site-builder/schema/testing/canvas";
import { describe, expect, it } from "vitest";
import {
  desktopFrom,
  frameHeight,
  isOnFrame,
  moveShape,
  narrowMode,
  readingOrder,
  resizeShape,
  snap,
} from "./geometry";

const box = (x: number, y: number, w: number, h: number, more = {}) =>
  shape("s", [], { x, y, w, h, ...more });

describe("snap", () => {
  it("rounds to the 24 px grid when on, to whole pixels when off", () => {
    expect(snap(35, true)).toBe(24);
    expect(snap(37, true)).toBe(48);
    expect(snap(35.4, false)).toBe(35);
  });
});

describe("desktopFrom", () => {
  it("is the smallest listed width that is at least 80% of the frame", () => {
    expect(desktopFrom(960)).toBe(768);
    expect(desktopFrom(1440)).toBe(1152);
    expect(desktopFrom(1200)).toBe(1024);
    expect(desktopFrom(400)).toBe(0);
    expect(desktopFrom(750)).toBe(600);
  });

  it("never starts the desktop layout wider than the frame itself", () => {
    // 80% of 1000 is 800, and the next listed width, 1024, is wider than the page.
    expect(desktopFrom(1000)).toBe(768);
    expect(desktopFrom(480)).toBe(0);
    expect(desktopFrom(5000)).toBe(1536);
  });
});

describe("narrowMode", () => {
  it("reflows a shape that would shrink below 60%", () => {
    expect(narrowMode(box(0, 0, 912, 384), 390)).toBe("reflow");
  });

  it("shrinks a shape with no text that is still at least 60%", () => {
    expect(narrowMode(box(0, 0, 480, 384), 390)).toBe("shrink");
    expect(narrowMode(box(0, 0, 912, 384), 744)).toBe("shrink");
  });

  it("reflows when the smallest text would drop under 14 px", () => {
    const text = (size: number) => ({
      id: "t",
      x: 0,
      y: 0,
      w: 100,
      h: 20,
      type: "text" as const,
      role: "body" as const,
      text: "x",
      font: null,
      size,
      color: null,
      align: "left" as const,
      wrap: true,
      action: { type: "none" as const },
    });
    // 358 / 480 = 0.75: 20 px stays above 14 px, 17 px does not.
    expect(narrowMode(box(0, 0, 480, 100, { items: [text(20)] }), 390)).toBe("shrink");
    expect(narrowMode(box(0, 0, 480, 100, { items: [text(17)] }), 390)).toBe("reflow");
  });

  it("always shrinks a sphere, which keeps its ratio", () => {
    expect(narrowMode(box(0, 0, 912, 912, { type: "sphere" }), 390)).toBe("shrink");
  });
});

describe("readingOrder", () => {
  it("sorts by y, then x, without changing the list", () => {
    const list = [box(300, 10, 1, 1), box(0, 50, 1, 1), box(100, 10, 1, 1)];
    expect(readingOrder(list).map((s) => [s.x, s.y])).toEqual([
      [100, 10],
      [300, 10],
      [0, 50],
    ]);
    expect(list[0]!.x).toBe(300);
  });
});

describe("frameHeight and isOnFrame", () => {
  const frame = { w: 960, h: 1200, shapes: [box(0, 1100, 100, 400)] };
  it("grows with the shapes, never below the frame", () => {
    expect(frameHeight(frame)).toBe(1500);
    expect(frameHeight({ ...frame, shapes: [] })).toBe(1200);
    expect(frameHeight({ ...frame, shapes: [] }, 1600)).toBe(1600);
  });

  it("follows the rule that liveSite uses for what is a draft", () => {
    expect(isOnFrame(box(900, 0, 100, 100), frame)).toBe(true);
    expect(isOnFrame(box(960, 0, 100, 100), frame)).toBe(false);
    expect(isOnFrame(box(0, -100, 100, 100), frame)).toBe(false);
    expect(isOnFrame(box(0, 1300, 100, 100), frame, true)).toBe(true);
    expect(isOnFrame(box(0, 1300, 100, 100), frame)).toBe(false);
  });
});

describe("moveShape", () => {
  it("moves by the drag, snapped to the grid when on", () => {
    expect(moveShape(box(24, 24, 96, 96), 30, 5, true)).toMatchObject({ x: 48, y: 24 });
    expect(moveShape(box(24, 24, 96, 96), 30, 5, false)).toMatchObject({ x: 54, y: 29 });
  });
});

describe("resizeShape", () => {
  it("keeps the opposite corner where it is", () => {
    const resized = resizeShape(box(24, 24, 240, 240), "nw", 48, 24, true);
    expect(resized).toMatchObject({ x: 72, y: 48, w: 192, h: 216 });
  });

  it("stops at 96 px", () => {
    const resized = resizeShape(box(24, 24, 240, 240), "se", -500, -500, false);
    expect(resized).toMatchObject({ x: 24, y: 24, w: 96, h: 96 });
    const west = resizeShape(box(24, 24, 240, 240), "nw", 500, 500, false);
    expect(west).toMatchObject({ x: 168, y: 168, w: 96, h: 96 });
  });

  it("changes one side only from a side handle, leaving the other off the grid as it was", () => {
    const at = box(24, 24, 250, 250);
    expect(resizeShape(at, "e", 48, 90, true)).toMatchObject({ x: 24, y: 24, w: 288, h: 250 });
    expect(resizeShape(at, "w", 48, 90, true)).toMatchObject({ x: 72, y: 24, w: 202, h: 250 });
    expect(resizeShape(at, "s", 90, 48, true)).toMatchObject({ x: 24, y: 24, w: 250, h: 288 });
    expect(resizeShape(at, "n", 90, 48, true)).toMatchObject({ x: 24, y: 72, w: 250, h: 202 });
  });

  it("keeps a sphere square from a side handle too", () => {
    const sphere = box(48, 48, 240, 240, { type: "sphere" });
    expect(resizeShape(sphere, "e", 48, 0, false)).toMatchObject({ x: 48, y: 48, w: 288, h: 288 });
    expect(resizeShape(sphere, "n", 0, 48, false)).toMatchObject({ x: 48, y: 96, w: 192, h: 192 });
  });

  it("keeps a sphere square", () => {
    const sphere = box(24, 24, 240, 240, { type: "sphere" });
    const grown = resizeShape(sphere, "se", 100, 20, false);
    expect(grown.w).toBe(grown.h);
    expect(grown).toMatchObject({ x: 24, y: 24, w: 340, h: 340 });
    const shrunk = resizeShape(sphere, "se", -500, -20, false);
    expect(shrunk).toMatchObject({ w: 96, h: 96 });
  });
});
