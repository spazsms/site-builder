import { snap } from "@site-builder/canvas";
import type { Asset, Frame, Item, Shape, SiteDocument } from "@site-builder/schema";
import { covers, newShapeId, shapeAt, uniqueName, type Box, type Point } from "./shapes";
import type { Corner } from "./selection-layer";
import { frameOf } from "./frames";

/** What the bar and the Add menu can put in a shape. Sliders, swatches and panels come with a fill or a template. */
export type ItemKind = "text" | "button" | "image" | "video" | "gif" | "pdf" | "object" | "field";

export const ITEM_KINDS: { type: ItemKind; label: string }[] = [
  { type: "text", label: "Text" },
  { type: "button", label: "Button" },
  { type: "image", label: "Image" },
  { type: "video", label: "Video" },
  { type: "gif", label: "GIF" },
  { type: "pdf", label: "PDF" },
  { type: "object", label: "3D" },
  { type: "field", label: "Email field" },
];

/** An item is never smaller than this, on either side. */
export const MIN_ITEM = 24;
/** Room left round a new item, where the shape is big enough. */
const PADDING = 24;

const DEFAULT_SIZE: Record<ItemKind, [number, number]> = {
  text: [240, 48],
  button: [168, 48],
  image: [240, 160],
  video: [240, 160],
  gif: [240, 160],
  pdf: [240, 72],
  object: [240, 240],
  field: [312, 72],
};

/** What a file slot takes: the asset kinds an item of that type can show. */
export const SLOT_KINDS: Partial<Record<Item["type"], Asset["kind"][]>> = {
  image: ["image", "gif"],
  gif: ["gif", "image"],
  video: ["video"],
  pdf: ["pdf"],
  object: ["model"],
};

export const newItemId = () => `i-${crypto.randomUUID().slice(0, 8)}`;

/** The text for people (a screen reader, a delete button) that names an item. */
export function itemLabel(item: Item): string {
  switch (item.type) {
    case "text":
      return item.text.trim().slice(0, 40) || "Text";
    case "button":
      return item.label.trim() || "Button";
    case "image":
    case "gif":
      return item.alt.trim() || (item.type === "gif" ? "GIF" : "Image");
    case "video":
    case "pdf":
    case "object":
      return item.label.trim() || ITEM_KINDS.find((kind) => kind.type === item.type)!.label;
    case "track":
      return "Gallery";
    case "stack":
      return "Card stack";
    case "field":
      return item.label.trim() || "Email field";
    default:
      return item.type;
  }
}

/** A box inside `shape` (px from its top left): no bigger than the shape, and not past its edges. */
export function fitInside(shape: Pick<Shape, "w" | "h">, box: Box): Box {
  const w = Math.max(1, Math.min(box.w, shape.w));
  const h = Math.max(1, Math.min(box.h, shape.h));
  return {
    x: Math.min(Math.max(0, box.x), shape.w - w),
    y: Math.min(Math.max(0, box.y), shape.h - h),
    w,
    h,
  };
}

/**
 * A new item of `type`, centred in `shape` (or on `middle`, a point of the page), and made smaller
 * to fit when the shape is small. Files start empty: they are chosen or dropped on the slot.
 */
export function newItem(type: ItemKind, shape: Shape, middle?: Point, snapOn = true): Item {
  const [dw, dh] = DEFAULT_SIZE[type];
  const w = Math.min(dw, Math.max(MIN_ITEM, shape.w - PADDING * 2));
  const h = Math.min(dh, Math.max(MIN_ITEM, shape.h - PADDING * 2));
  const centre = middle ?? { x: shape.x + shape.w / 2, y: shape.y + shape.h / 2 };
  const box = fitInside(shape, {
    x: snap(centre.x - shape.x - w / 2, snapOn),
    y: snap(centre.y - shape.y - h / 2, snapOn),
    w,
    h,
  });
  const base = { id: newItemId(), ...box };
  switch (type) {
    case "text":
      return {
        ...base,
        type,
        role: "body",
        text: "Your text",
        font: null,
        size: 24,
        color: null,
        align: "left",
        wrap: true,
        action: { type: "none" },
      };
    case "button":
      return {
        ...base,
        type,
        label: "Button",
        look: "filled",
        size: "m",
        bg: null,
        fg: null,
        radius: 12,
        action: { type: "none" },
      };
    case "image":
    case "gif":
      return { ...base, type, assetId: null, alt: "", action: { type: "none" } };
    case "video":
    case "pdf":
      return { ...base, type, assetId: null, label: "", action: { type: "none" } };
    case "object":
      return { ...base, type, assetId: null, posterId: null, label: "", mode: "turn" };
    case "field": {
      // A name is the key of its value in a submission, so two fields of a form cannot share one.
      const taken = new Set(shape.items.map((item) => item.type === "field" && item.name));
      let name = "email";
      for (let n = 2; taken.has(name); n++) name = `email${n}`;
      return { ...base, type, name, label: "Email", input: "email", required: true };
    }
  }
}

/** The item's box on the page, which is where it is drawn. */
export const pageBox = (shape: Box, item: Box): Box => ({
  x: shape.x + item.x,
  y: shape.y + item.y,
  w: item.w,
  h: item.h,
});

/** The item on top at a point of the page, if it is one of this shape's. */
export function itemAt(shape: Shape, p: Point): Item | null {
  for (let i = shape.items.length - 1; i >= 0; i--) {
    const box = pageBox(shape, shape.items[i]!);
    if (p.x >= box.x && p.y >= box.y && p.x <= box.x + box.w && p.y <= box.y + box.h) {
      return shape.items[i]!;
    }
  }
  return null;
}

/** An item moved by `dx`, `dy`; it stops at the shape's edges. */
export function moveItem(shape: Shape, item: Item, dx: number, dy: number, snapOn: boolean): Item {
  const box = fitInside(shape, {
    x: snap(item.x + dx, snapOn),
    y: snap(item.y + dy, snapOn),
    w: item.w,
    h: item.h,
  });
  return { ...item, x: box.x, y: box.y };
}

/** One corner of an item dragged by `dx`, `dy`, as `resizeShape` does for a shape: down to 24 px, and not past the shape. */
export function resizeItem(
  shape: Shape,
  item: Item,
  corner: Corner,
  dx: number,
  dy: number,
  snapOn: boolean,
): Item {
  const across = corner.includes("e") || corner.includes("w");
  const down = corner.includes("n") || corner.includes("s");
  const east = !corner.includes("w");
  const south = !corner.includes("n");
  const fixedX = east ? item.x : item.x + item.w;
  const fixedY = south ? item.y : item.y + item.h;
  const edge = (moved: number, fixed: number, positive: boolean, limit: number) => {
    const wanted = Math.min(Math.max(snap(moved, snapOn), 0), limit);
    return positive ? Math.max(fixed + MIN_ITEM, wanted) : Math.min(fixed - MIN_ITEM, wanted);
  };
  // A side handle leaves the other dimension as it is.
  const toX = across
    ? edge(east ? item.x + item.w + dx : item.x + dx, fixedX, east, shape.w)
    : item.x + item.w;
  const toY = down
    ? edge(south ? item.y + item.h + dy : item.y + dy, fixedY, south, shape.h)
    : item.y + item.h;
  return {
    ...item,
    x: Math.min(fixedX, toX),
    y: Math.min(fixedY, toY),
    w: Math.abs(toX - fixedX),
    h: Math.abs(toY - fixedY),
  };
}

/** The same arrow-key moves as for a shape: 24 px, or 1 px with snap off; with Shift they resize. */
export function nudgeItem(
  shape: Shape,
  item: Item,
  key: string,
  shift: boolean,
  snapOn: boolean,
): Item {
  const step = snapOn ? 24 : 1;
  const direction: Record<string, [number, number]> = {
    ArrowLeft: [-step, 0],
    ArrowRight: [step, 0],
    ArrowUp: [0, -step],
    ArrowDown: [0, step],
  };
  const move = direction[key];
  if (!move) return item;
  return shift
    ? resizeItem(shape, item, "se", move[0], move[1], snapOn)
    : moveItem(shape, item, move[0], move[1], snapOn);
}

/**
 * `next` is `previous` after a move or a resize. When its size changed, what is in it grows or
 * shrinks with it: every item's place and size, and the size of a text, by the same ratios.
 */
export function rescale(previous: Shape, next: Shape): Shape {
  if (previous.w === next.w && previous.h === next.h) return next;
  const sx = next.w / previous.w;
  const sy = next.h / previous.h;
  return {
    ...next,
    items: next.items.map((item) => {
      const scaled = {
        ...item,
        x: Math.round(item.x * sx),
        y: Math.round(item.y * sy),
        w: Math.max(1, Math.round(item.w * sx)),
        h: Math.max(1, Math.round(item.h * sy)),
      };
      if (scaled.type !== "text") return scaled;
      return {
        ...scaled,
        size: Math.min(200, Math.max(8, Math.round(scaled.size * Math.min(sx, sy)))),
      };
    }),
  };
}

/** Where an item being dragged would land if it were let go now. */
export type Drop = { kind: "inside" } | { kind: "shape"; shape: Shape } | { kind: "page" };

/** A loose shape with one item is only that item's holder: it moves, and goes, with it. */
const isHolder = (shape: Shape) => shape.type === "loose" && shape.items.length === 1;

/**
 * An item stays in its shape while the pointer is over the shape: dragging the item past the edge
 * only stops it there. Once the pointer is out, it is dropped in the shape under it, or on the page.
 * A loose item has no shape to stay in: it goes where the pointer takes it.
 */
export function dropTarget(frame: Frame, source: Shape, at: Point): Drop {
  if (!isHolder(source) && covers(source, at)) return { kind: "inside" };
  const over = shapeAt(frame, at);
  return over && over.id !== source.id ? { kind: "shape", shape: over } : { kind: "page" };
}

const shapeOf = (doc: SiteDocument, pageId: string, shapeId: string) =>
  frameOf(doc, pageId)?.shapes.find((shape) => shape.id === shapeId);

/** Edit: puts an item on top of a shape. */
export function addItem(doc: SiteDocument, pageId: string, shapeId: string, item: Item) {
  shapeOf(doc, pageId, shapeId)?.items.push(item);
}

/**
 * Edit: an email field for the button `itemId`, in its shape: above the button when there is room,
 * else below it, and the shape grows to hold it.
 */
export function addFieldFor(doc: SiteDocument, pageId: string, shapeId: string, itemId: string) {
  const shape = shapeOf(doc, pageId, shapeId);
  const button = shape?.items.find((item) => item.id === itemId);
  if (!shape || !button) return;
  const [dw, h] = DEFAULT_SIZE.field;
  const gap = PADDING / 2;
  const w = Math.min(dw, Math.max(240, shape.w));
  const y = button.y >= h + gap ? button.y - h - gap : button.y + button.h + gap;
  const field = newItem("field", shape);
  shape.w = Math.max(shape.w, w);
  shape.h = Math.max(shape.h, y + h);
  shape.items.push({ ...field, x: Math.min(button.x, shape.w - w), y, w, h });
}

/** Edit: replaces the item that has this one's id. */
export function putItem(doc: SiteDocument, pageId: string, shapeId: string, item: Item) {
  const items = shapeOf(doc, pageId, shapeId)?.items;
  const at = items?.findIndex((candidate) => candidate.id === item.id) ?? -1;
  if (items && at !== -1) items[at] = item;
}

/** Edit: moves an item one place in its shape's paint order: the last is on top. */
export function stepItem(
  doc: SiteDocument,
  pageId: string,
  shapeId: string,
  itemId: string,
  step: 1 | -1,
) {
  const items = shapeOf(doc, pageId, shapeId)?.items;
  const from = items?.findIndex((item) => item.id === itemId) ?? -1;
  const to = from + step;
  if (!items || from === -1 || to < 0 || to >= items.length) return;
  items.splice(to, 0, ...items.splice(from, 1));
}

/** Edit: deletes an item. A loose shape left with none goes with it. */
export function removeItem(doc: SiteDocument, pageId: string, shapeId: string, itemId: string) {
  const frame = frameOf(doc, pageId);
  const shape = shapeOf(doc, pageId, shapeId);
  if (!frame || !shape) return;
  shape.items = shape.items.filter((item) => item.id !== itemId);
  if (shape.type === "loose" && !shape.items.length) {
    frame.shapes = frame.shapes.filter((other) => other.id !== shape.id);
  }
}

/** A shape of its own for something put straight on the page: it is as big as the item. */
export function looseShape(frame: Frame, item: Item, box: Box, pinned = true): Shape {
  return {
    id: newShapeId(),
    type: "loose",
    name: uniqueName(frame, itemLabel(item)),
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
    pinned,
    fill: null,
    points: [],
    items: [{ ...item, x: 0, y: 0, w: box.w, h: box.h }],
  };
}

/**
 * Edit: takes an item out of its shape and puts it in another (`box` is where, in px of the page),
 * or on the page as a `loose` shape. Returns the id of the shape that now holds it. One call is
 * one undo step.
 */
export function moveItemTo(
  doc: SiteDocument,
  pageId: string,
  from: { shapeId: string; itemId: string },
  to: { shapeId: string } | null,
  box: Box,
): string | null {
  const frame = frameOf(doc, pageId);
  const source = shapeOf(doc, pageId, from.shapeId);
  const item = source?.items.find((candidate) => candidate.id === from.itemId);
  if (!frame || !source || !item) return null;
  const target = to ? shapeOf(doc, pageId, to.shapeId) : null;
  if (to && !target) return null;
  if (isHolder(source)) {
    if (!target) {
      Object.assign(source, { x: box.x, y: box.y });
      return source.id;
    }
    frame.shapes = frame.shapes.filter((shape) => shape.id !== source.id);
  }
  source.items = source.items.filter((candidate) => candidate.id !== item.id);
  if (target) {
    const inside = fitInside(target, { ...box, x: box.x - target.x, y: box.y - target.y });
    target.items.push({ ...item, ...inside });
    return target.id;
  }
  const loose = looseShape(frame, item, box);
  frame.shapes.push(loose);
  return loose.id;
}
