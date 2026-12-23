import type { Item } from "@site-builder/schema";
import { describe, expect, it } from "vitest";
import {
  canvasSite,
  shape as makeShape,
  textItem,
} from "../../../../packages/schema/testing/canvas";
import {
  addItem,
  dropTarget,
  itemAt,
  itemLabel,
  moveItem,
  moveItemTo,
  newItem,
  nudgeItem,
  putItem,
  removeItem,
  rescale,
  resizeItem,
} from "./items";

const frame = (doc = canvasSite()) => doc.pages.find((page) => page.canvas)!.canvas!;
const pageId = (doc = canvasSite()) => doc.pages.find((page) => page.canvas)!.id;

describe("a new item", () => {
  const box = makeShape("box", [], { x: 100, y: 100, w: 480, h: 384 });

  it("is centred in its shape, on the grid", () => {
    expect(newItem("button", box)).toMatchObject({ type: "button", x: 168, y: 168, w: 168, h: 48 });
  });

  it("is centred on a point of the page when it has one", () => {
    const item = newItem("image", box, { x: 200, y: 200 });
    expect(item).toMatchObject({ x: 0, y: 24, w: 240, h: 160 });
  });

  it("shrinks to fit a small shape and never leaves it", () => {
    const small = makeShape("small", [], { x: 0, y: 0, w: 120, h: 96 });
    const item = newItem("image", small);
    expect(item.w).toBeLessThanOrEqual(120 - 48);
    expect(item.h).toBeLessThanOrEqual(96 - 48);
    expect(item.x).toBeGreaterThanOrEqual(0);
    expect(item.x + item.w).toBeLessThanOrEqual(small.w);
  });

  it("starts a picture or a file empty, and a text with words", () => {
    expect(newItem("image", box)).toMatchObject({ assetId: null, alt: "" });
    expect(newItem("video", box)).toMatchObject({ assetId: null });
    expect(newItem("object", box)).toMatchObject({ assetId: null, mode: "turn" });
    expect(newItem("text", box)).toMatchObject({ role: "body", text: "Your text" });
  });

  it("has a name a person can read", () => {
    expect(itemLabel(newItem("button", box))).toBe("Button");
    expect(itemLabel({ ...newItem("image", box), alt: "A speaker" } as never)).toBe("A speaker");
  });
});

describe("moving and resizing an item", () => {
  const holder = makeShape("holder", [], { w: 480, h: 384 });
  const item = { ...newItem("image", holder), x: 24, y: 24, w: 240, h: 160 };

  it("stops at the edges of its shape", () => {
    expect(moveItem(holder, item, -500, 0, true).x).toBe(0);
    expect(moveItem(holder, item, 500, 500, true)).toMatchObject({ x: 240, y: 224 });
  });

  it("snaps to the grid, or moves by a pixel with snap off", () => {
    expect(moveItem(holder, item, 30, 0, true).x).toBe(48);
    expect(moveItem(holder, item, 3, 0, false).x).toBe(27);
  });

  it("changes one side only from a side handle", () => {
    const wider = resizeItem(holder, item, "e", 48, 48, true);
    expect(wider).toMatchObject({ y: item.y, h: item.h });
    expect(wider.w).toBeGreaterThan(item.w);
    const taller = resizeItem(holder, item, "s", 48, 48, true);
    expect(taller).toMatchObject({ x: item.x, w: item.w });
    expect(taller.h).toBeGreaterThan(item.h);
  });

  it("resizes from a corner, down to 24 px and not past the shape", () => {
    expect(resizeItem(holder, item, "se", 1000, 1000, true)).toMatchObject({ w: 456, h: 360 });
    expect(resizeItem(holder, item, "se", -1000, -1000, true)).toMatchObject({ w: 24, h: 24 });
    expect(resizeItem(holder, item, "nw", -1000, -1000, true)).toMatchObject({
      x: 0,
      y: 0,
      w: 264,
      h: 184,
    });
  });

  it("answers the arrow keys as a shape does", () => {
    expect(nudgeItem(holder, item, "ArrowRight", false, true).x).toBe(48);
    expect(nudgeItem(holder, item, "ArrowRight", true, true).w).toBe(264);
    expect(nudgeItem(holder, item, "a", false, true)).toBe(item);
  });
});

describe("finding an item", () => {
  it("returns the topmost item at a point of the page", () => {
    const top = { ...newItem("button", makeShape("s", [])), x: 24, y: 24, w: 100, h: 100 };
    const under = { ...top, id: "under", w: 300 };
    const holder = makeShape("s", [under, top], { x: 50, y: 50 });
    expect(itemAt(holder, { x: 90, y: 90 })?.id).toBe(top.id);
    expect(itemAt(holder, { x: 300, y: 90 })?.id).toBe("under");
    expect(itemAt(holder, { x: 10, y: 10 })).toBeNull();
  });
});

describe("where a dragged item lands", () => {
  const doc = canvasSite();
  const shapes = frame(doc).shapes;
  const source = shapes[0]!;
  const other = shapes.find((candidate) => candidate.id !== source.id)!;

  it("stays inside while the pointer is over its own shape", () => {
    expect(dropTarget(frame(doc), source, { x: source.x + 10, y: source.y + 10 })).toEqual({
      kind: "inside",
    });
  });

  it("goes to the shape under the pointer, once it is out", () => {
    const at = { x: other.x + other.w / 2, y: other.y + other.h / 2 };
    const drop = dropTarget(frame(doc), source, at);
    expect(drop.kind === "shape" && drop.shape.id).toBe(other.id);
  });

  it("goes to the page when nothing is under the pointer", () => {
    expect(dropTarget(frame(doc), source, { x: 19_000, y: 19_000 })).toEqual({ kind: "page" });
  });
});

describe("editing the items of a shape", () => {
  it("adds, replaces and removes an item", () => {
    const doc = canvasSite();
    const holder = frame(doc).shapes[0]!;
    const added = newItem("button", holder);
    addItem(doc, pageId(doc), holder.id, added);
    expect(frame(doc).shapes[0]!.items.at(-1)).toEqual(added);
    putItem(doc, pageId(doc), holder.id, { ...added, label: "Go" } as never);
    expect(frame(doc).shapes[0]!.items.at(-1)).toMatchObject({ label: "Go" });
    removeItem(doc, pageId(doc), holder.id, added.id);
    expect(frame(doc).shapes[0]!.items.some((item) => item.id === added.id)).toBe(false);
  });

  it("moves an item to another shape, keeping its id and its place on the page", () => {
    const doc = canvasSite();
    const [a, b] = frame(doc).shapes as [
      ReturnType<typeof makeShape>,
      ReturnType<typeof makeShape>,
    ];
    const item = a.items[0]!;
    const box = { x: b.x + 48, y: b.y + 24, w: item.w, h: item.h };
    const target = moveItemTo(
      doc,
      pageId(doc),
      { shapeId: a.id, itemId: item.id },
      { shapeId: b.id },
      box,
    );
    expect(target).toBe(b.id);
    const after = frame(doc).shapes;
    expect(after.find((s) => s.id === a.id)!.items.some((i) => i.id === item.id)).toBe(false);
    expect(after.find((s) => s.id === b.id)!.items.at(-1)).toMatchObject({
      id: item.id,
      x: 48,
      y: 24,
    });
  });

  it("drops an item on the page as a loose shape as big as the item", () => {
    const doc = canvasSite();
    const a = frame(doc).shapes[0]!;
    const item = a.items[0]!;
    const id = moveItemTo(doc, pageId(doc), { shapeId: a.id, itemId: item.id }, null, {
      x: 600,
      y: 900,
      w: item.w,
      h: item.h,
    });
    const loose = frame(doc).shapes.find((s) => s.id === id)!;
    expect(loose).toMatchObject({
      type: "loose",
      x: 600,
      y: 900,
      w: item.w,
      h: item.h,
      pinned: true,
    });
    expect(loose.items).toEqual([{ ...item, x: 0, y: 0 }]);
  });

  it("moves a loose shape with its only item, and leaves no empty one behind", () => {
    const doc = canvasSite();
    const a = frame(doc).shapes[0]!;
    const { id: itemId, w, h } = a.items[0]!;
    const at = (x: number, y: number) => ({ x, y, w, h });
    const id = moveItemTo(doc, pageId(doc), { shapeId: a.id, itemId }, null, at(600, 900))!;
    const count = frame(doc).shapes.length;

    expect(moveItemTo(doc, pageId(doc), { shapeId: id, itemId }, null, at(48, 96))).toBe(id);
    expect(frame(doc).shapes).toHaveLength(count);
    expect(frame(doc).shapes.find((s) => s.id === id)).toMatchObject({ x: 48, y: 96 });

    moveItemTo(doc, pageId(doc), { shapeId: id, itemId }, { shapeId: a.id }, at(a.x, a.y));
    expect(frame(doc).shapes.map((s) => s.id)).not.toContain(id);
  });

  it("removes a loose shape with its last item, and keeps a drawn one", () => {
    const doc = canvasSite();
    const a = frame(doc).shapes[0]!;
    const { id: itemId, w, h } = a.items[0]!;
    const box = { x: 600, y: 900, w, h };
    const id = moveItemTo(doc, pageId(doc), { shapeId: a.id, itemId }, null, box)!;

    removeItem(doc, pageId(doc), id, itemId);
    expect(frame(doc).shapes.map((s) => s.id)).not.toContain(id);
    expect(frame(doc).shapes.map((s) => s.id)).toContain(a.id);
  });

  it("does nothing when the item or the target is gone", () => {
    const doc = canvasSite();
    const before = JSON.stringify(doc);
    const a = frame(doc).shapes[0]!;
    const box = { x: 0, y: 0, w: 10, h: 10 };
    expect(moveItemTo(doc, pageId(doc), { shapeId: a.id, itemId: "nope" }, null, box)).toBeNull();
    expect(
      moveItemTo(
        doc,
        pageId(doc),
        { shapeId: a.id, itemId: a.items[0]!.id },
        { shapeId: "nope" },
        box,
      ),
    ).toBeNull();
    expect(JSON.stringify(doc)).toBe(before);
  });
});

describe("resizing a shape", () => {
  it("scales what is in it", () => {
    const before = makeShape("s", [{ ...textItem("t", "Hi"), x: 24, y: 48, w: 240, h: 48 }], {
      w: 480,
      h: 384,
    });
    const after = rescale(before, { ...before, w: 240, h: 192 });
    expect(after.items[0]).toMatchObject({ x: 12, y: 24, w: 120, h: 24, size: 18 });
  });

  it("leaves a shape that only moved as it is", () => {
    const before = makeShape("s", [textItem("t", "Hi")]);
    const moved = { ...before, x: 96 };
    expect(rescale(before, moved)).toBe(moved);
  });

  it("keeps every item at least a pixel and a text between 8 and 200 px", () => {
    const tiny = { ...textItem("t", "Hi"), w: 10, h: 10, size: 9 } as Item;
    const before = makeShape("s", [tiny], { w: 960, h: 960 });
    const after = rescale(before, { ...before, w: 96, h: 96 });
    expect(after.items[0]).toMatchObject({ w: 1, h: 1, size: 8 });
  });
});
