import type { FillResult } from "@site-builder/contract";
import { ShapeSchema } from "@site-builder/schema";
import type { Shape } from "@site-builder/schema";
import { shape } from "@site-builder/schema/testing/canvas";
import { describe, expect, it } from "vitest";
import { applyFill } from "./fill";

type LayoutResult = Extract<FillResult, { kind: "layout" }>;
const LAYOUTS: LayoutResult["layout"][] = [
  "hero",
  "viewer",
  "parts",
  "colour",
  "form",
  "track",
  "stack",
];
const layout = (name: LayoutResult["layout"], over: Partial<LayoutResult> = {}): LayoutResult => ({
  kind: "layout",
  layout: name,
  name: "Filled",
  title: "Small enough to lose.\nLoud enough to find.",
  body: "A pocket speaker with a loop on top, made for places speakers do not usually go.",
  button: "Join the list",
  assetId: "model",
  panels: [{ heading: "Kitchen", text: "On the shelf" }],
  colors: [{ name: "Ember", hex: "#d4440f" }],
  fill: null,
  ...over,
});
const ids = () => {
  let n = 0;
  return () => `n${++n}`;
};
const sized = (w: number, h: number, type: Shape["type"] = "rect"): Shape => ({
  ...shape("s", [], { w, h }),
  type,
});

const expectTidy = (filled: Shape) => {
  ShapeSchema.parse(filled);
  filled.items.forEach((item, i) => {
    expect(item.x).toBeGreaterThanOrEqual(0);
    expect(item.y).toBeGreaterThanOrEqual(0);
    expect(item.x + item.w).toBeLessThanOrEqual(filled.w);
    expect(item.y + item.h).toBeLessThanOrEqual(filled.h);
    for (const other of filled.items.slice(i + 1)) {
      const apart =
        item.x + item.w <= other.x ||
        other.x + other.w <= item.x ||
        item.y + item.h <= other.y ||
        other.y + other.h <= item.y;
      expect(apart, `${item.type} over ${other.type}`).toBe(true);
    }
  });
};

describe("applyFill", () => {
  const sizes = [96, 360, 960];
  const shapes = (["rect", "sphere", "free", "sketch"] as const).flatMap((type) =>
    sizes.flatMap((w) => sizes.map((h) => [type, w, h] as const)),
  );

  it.each(LAYOUTS)("keeps the %s layout inside the shape, without overlap", (name) => {
    for (const [type, w, h] of shapes) {
      const filled = applyFill(sized(w, h, type), layout(name), ids());
      expect(filled.items.length).toBeGreaterThan(0);
      expectTidy(filled);
    }
  });

  it("replaces what was there, and keeps the background unless one is given", () => {
    const before = { ...sized(360, 216), fill: "#e7d9a8" };
    const filled = applyFill(before, layout("hero"), ids());
    const again = applyFill(filled, layout("form", { fill: "#10131c" }), ids());
    expect(filled).toMatchObject({ name: "Filled", fill: "#e7d9a8" });
    expect(again.fill).toBe("#10131c");
    expect(again.items.map((item) => item.type)).toEqual(["text", "field", "button"]);
    expect(again.items.at(-1)).toMatchObject({ action: { type: "form" } });
  });

  it("starts other buttons with no action", () => {
    const filled = applyFill(sized(360, 360), layout("hero"), ids());
    expect(filled.items.find((item) => item.type === "button")).toMatchObject({
      action: { type: "none" },
    });
  });

  it("ties the slider and the swatches to the object", () => {
    const viewer = applyFill(sized(360, 360), layout("viewer"), ids()).items;
    expect(viewer[1]).toMatchObject({ type: "slider", objectId: viewer[0]!.id });
    const colour = applyFill(sized(360, 360), layout("colour"), ids()).items;
    const object = colour.find((item) => item.type === "object")!;
    expect(colour.find((item) => item.type === "swatches")).toMatchObject({ objectId: object.id });
  });

  it("only changes the background", () => {
    const before = { ...shape("s", []), fill: "#ffffff" };
    expect(applyFill(before, { kind: "fill", fill: null }, ids())).toEqual({
      ...before,
      fill: null,
    });
  });

  it("adds below what is there", () => {
    const hero = applyFill(sized(360, 600), layout("hero"), ids());
    const added = applyFill(hero, { kind: "add", item: "button", text: "Button" }, ids());
    expect(added.items).toHaveLength(hero.items.length + 1);
    expectTidy({ ...added, items: added.items.map((item, i) => ({ ...item, id: `u${i}` })) });
  });

  it("leaves the shape alone for a request it does not know", () => {
    const before = sized(360, 216);
    expect(applyFill(before, { kind: "unsupported", reason: "no" }, ids())).toBe(before);
  });
});
