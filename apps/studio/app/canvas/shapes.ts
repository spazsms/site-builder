import { GRID, moveShape, MIN_SIZE, resizeShape, snap } from "@site-builder/canvas";
import type { Frame, Shape, SiteDocument } from "@site-builder/schema";
import { frameOf } from "./frames";

export interface Point {
  x: number;
  y: number;
}
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export type DrawnType = "rect" | "sphere";

/** A drag shorter than this on either side places the default size instead. */
export const DRAG_MIN = 72;
const DEFAULT_SIZE: Record<DrawnType | "free", [number, number]> = {
  rect: [360, 216],
  sphere: [240, 240],
  free: [360, 216],
};
const KIND_NAME = { rect: "Rectangle", sphere: "Sphere", free: "Free form" } as const;

/**
 * The box that a drag from `from` to `to` draws, in page px. Both corners snap to the grid. A drag
 * under 72 px on either side is a click, and places the default size with its top left where the
 * drag began; a drawn side is never under 96 px; a sphere is as wide as its longer side.
 */
export function drawnShape(type: DrawnType, from: Point, to: Point, snapOn: boolean): Box {
  const x0 = snap(from.x, snapOn);
  const y0 = snap(from.y, snapOn);
  if (Math.abs(to.x - from.x) < DRAG_MIN || Math.abs(to.y - from.y) < DRAG_MIN) {
    const [w, h] = DEFAULT_SIZE[type];
    return { x: x0, y: y0, w, h };
  }
  const dx = snap(to.x, snapOn) - x0;
  const dy = snap(to.y, snapOn) - y0;
  let w = Math.max(MIN_SIZE, Math.abs(dx));
  let h = Math.max(MIN_SIZE, Math.abs(dy));
  if (type === "sphere") w = h = Math.max(w, h);
  return { x: dx < 0 ? x0 - w : x0, y: dy < 0 ? y0 - h : y0, w, h };
}

/**
 * Where a size template lands when it is placed at `p`: centred on the pointer, and when the pointer
 * is over the page kept inside its 24 px margins (a modal also inside its height), on the grid.
 */
export function templateBox(
  frame: { w: number; h: number },
  modal: boolean,
  p: Point,
  size: { w: number; h: number },
  snapOn: boolean,
): Box {
  let x = snap(p.x - size.w / 2, snapOn);
  let y = snap(p.y - size.h / 2, snapOn);
  const height = modal ? frame.h : Infinity;
  if (p.x >= 0 && p.x <= frame.w && p.y >= 0 && p.y <= height) {
    const clamp = (n: number, min: number, max: number) =>
      Math.max(min, Math.min(Math.max(min, max), n));
    x = Math.floor(clamp(x, GRID, frame.w - GRID - size.w) / GRID) * GRID;
    y = Math.floor(clamp(y, GRID, height - size.h) / GRID) * GRID;
  }
  return { x, y, w: size.w, h: size.h };
}

/** The default outline of a free form: a rounded, slightly uneven loop (the design's). */
export function blob(): [number, number][] {
  const loop: Point[] = Array.from({ length: 60 }, (_, i) => {
    const t = (i / 60) * Math.PI * 2;
    const r =
      1 + 0.1 * Math.sin(2 * t + 0.7) + 0.075 * Math.sin(3 * t + 2.2) + 0.03 * Math.cos(5 * t);
    return { x: Math.cos(t) * r, y: Math.sin(t) * r };
  });
  return fitPoints(loop).points;
}

/** The box around some points, and the points as 0 to 1 of it. */
function fitPoints(points: Point[]): Box & { points: [number, number][] } {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  const w = Math.max(...xs) - x || 1;
  const h = Math.max(...ys) - y || 1;
  return { x, y, w, h, points: points.map((p) => [(p.x - x) / w, (p.y - y) / h]) };
}

/** Two passes of averaging each point with its neighbours, so a hand-drawn loop has no corners. */
function smooth(points: [number, number][]): [number, number][] {
  let loop = points;
  for (let pass = 0; pass < 2; pass++) {
    const last = loop.length - 1;
    loop = loop.map(([x, y], i) => {
      const a = loop[i === 0 ? last : i - 1]!;
      const b = loop[i === last ? 0 : i + 1]!;
      return [(a[0] + x * 2 + b[0]) / 4, (a[1] + y * 2 + b[1]) / 4];
    });
  }
  return loop;
}

/**
 * A free form from the points of a stroke, in page px. The outline is smoothed and thinned to at
 * most 80 points. A stroke too short, or a shape under 96 px, gives the default blob, with its top
 * left where the stroke began.
 */
export function freeShape(
  stroke: Point[],
  from: Point,
  snapOn: boolean,
): Box & { points: [number, number][] } {
  if (stroke.length >= 8) {
    const fit = fitPoints(stroke);
    if (fit.w >= MIN_SIZE && fit.h >= MIN_SIZE) {
      const every = Math.max(1, Math.floor(fit.points.length / 80));
      const thinned = fit.points.filter((_, i) => i % every === 0);
      const smoothed = fitPoints(smooth(thinned).map(([x, y]) => ({ x, y }))).points;
      return {
        x: Math.round(fit.x),
        y: Math.round(fit.y),
        w: Math.round(fit.w),
        h: Math.round(fit.h),
        points: smoothed,
      };
    }
  }
  const [w, h] = DEFAULT_SIZE.free;
  return { x: snap(from.x, snapOn), y: snap(from.y, snapOn), w, h, points: blob() };
}

const inEllipse = (box: Box, p: Point) =>
  ((p.x - box.x - box.w / 2) / (box.w / 2)) ** 2 + ((p.y - box.y - box.h / 2) / (box.h / 2)) ** 2 <=
  1;

function inPolygon(shape: Shape, p: Point) {
  const at = shape.points.map(([x, y]): Point => ({
    x: shape.x + x * shape.w,
    y: shape.y + y * shape.h,
  }));
  let inside = false;
  for (let i = 0, j = at.length - 1; i < at.length; j = i++) {
    const a = at[i]!;
    const b = at[j]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

export function covers(shape: Shape, p: Point) {
  if (p.x < shape.x || p.y < shape.y || p.x > shape.x + shape.w || p.y > shape.y + shape.h) {
    return false;
  }
  if (shape.type === "sphere") return inEllipse(shape, p);
  if ((shape.type === "free" || shape.type === "sketch") && shape.points.length >= 3) {
    return inPolygon(shape, p);
  }
  return true;
}

/** The shape drawn on top at `p`: floating shapes lie above pinned ones, later ones above earlier. */
export function shapeAt(frame: Frame, p: Point): Shape | null {
  const top = [...frame.shapes].reverse();
  return (
    top.find((shape) => !shape.pinned && covers(shape, p)) ??
    top.find((shape) => shape.pinned && covers(shape, p)) ??
    null
  );
}

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
export const isArrow = (key: string) => key in ARROWS;

/**
 * An arrow key on a selected shape: it moves by 24 px (1 px with snap off); with Shift it resizes
 * from its bottom right corner instead. Any other key leaves the shape as it was.
 */
export function nudge(shape: Shape, key: string, shift: boolean, snapOn: boolean): Shape {
  const direction = ARROWS[key];
  if (!direction) return shape;
  const step = snapOn ? GRID : 1;
  const [dx, dy] = [direction[0] * step, direction[1] * step];
  return shift ? resizeShape(shape, "se", dx, dy, snapOn) : moveShape(shape, dx, dy, snapOn);
}

export const newShapeId = () => `s-${crypto.randomUUID().slice(0, 8)}`;

/** "Rectangle", then "Rectangle 2", and so on: a list of shapes is read by name. */
export function uniqueName(frame: Frame, base: string): string {
  const taken = new Set(frame.shapes.map((shape) => shape.name));
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base} ${n}`)) n++;
  return `${base} ${n}`;
}

/** A new, empty shape pinned to the page, named after its kind. */
export function newShape(
  frame: Frame,
  type: DrawnType | "free",
  box: Box,
  points: [number, number][] = [],
): Shape {
  return {
    id: newShapeId(),
    type,
    name: uniqueName(frame, KIND_NAME[type]),
    ...box,
    pinned: true,
    fill: null,
    points,
    items: [],
  };
}

/** Edit for `useEditor().edit`: puts a shape on top of the page. */
export function addShape(doc: SiteDocument, pageId: string, shape: Shape) {
  frameOf(doc, pageId)?.shapes.push(shape);
}

/** Edit: replaces the shape that has this one's id (a move, a resize or a change of any field). */
export function putShape(doc: SiteDocument, pageId: string, shape: Shape) {
  const shapes = frameOf(doc, pageId)?.shapes;
  const at = shapes?.findIndex((candidate) => candidate.id === shape.id) ?? -1;
  if (shapes && at !== -1) shapes[at] = shape;
}

export function removeShape(doc: SiteDocument, pageId: string, shapeId: string) {
  const frame = frameOf(doc, pageId);
  if (frame) frame.shapes = frame.shapes.filter((shape) => shape.id !== shapeId);
}

export function setPinned(doc: SiteDocument, pageId: string, shapeId: string, pinned: boolean) {
  const shape = frameOf(doc, pageId)?.shapes.find((candidate) => candidate.id === shapeId);
  if (shape) shape.pinned = pinned;
}

/** Edit: moves a shape to another place in the paint order (`to` is the index it ends at). */
export function reorderShape(doc: SiteDocument, pageId: string, from: number, to: number) {
  const shapes = frameOf(doc, pageId)?.shapes;
  if (!shapes || !shapes[from] || to < 0 || to >= shapes.length) return;
  shapes.splice(to, 0, ...shapes.splice(from, 1));
}
