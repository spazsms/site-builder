import { isOnFrame, type Frame, type Shape } from "@site-builder/schema";

export { isOnFrame };

/** The grid, in px. */
export const GRID = 24;
/** A shape is never smaller than this, on either side. */
export const MIN_SIZE = 96;
const MAX_SIZE = 20_000;

/** The 24 px grid when `on`, else whole pixels. */
export function snap(value: number, on: boolean): number {
  return on ? Math.round(value / GRID) * GRID : Math.round(value);
}

/** By y, then x: the order a person reads the page in, and so the order of the DOM. */
export function readingOrder<T extends { x: number; y: number }>(list: T[]): T[] {
  return [...list].sort((a, b) => a.y - b.y || a.x - b.x);
}

/** A frame grows down with its shapes. `min` is the room the editor wants below them. */
export function frameHeight(frame: Frame, min = 0): number {
  return Math.max(frame.h, min, ...frame.shapes.map((shape) => shape.y + shape.h));
}

/** The widths that a page switches from its desktop layout at (0: it never does). */
const DESKTOP_FROM = [0, 600, 768, 1024, 1152, 1280, 1536] as const;
type DesktopFrom = (typeof DESKTOP_FROM)[number];

/**
 * The container width from which a frame of width `w` keeps its desktop layout, scaled down
 * together: the smallest listed width that is at least 80% of `w`, so a 1440 px page still fits a
 * 1280 px laptop. A frame of 400 px or less has none. The width is never above `w` itself, since the
 * frame would then be in its narrow layout even where it fits: the largest listed width that is at
 * most 80% of `w` stands in.
 */
export function desktopFrom(w: number): DesktopFrom {
  if (w <= 400) return 0;
  const wanted = w * 0.8;
  const from = DESKTOP_FROM.find((width) => width >= wanted) ?? 1536;
  if (from <= w) return from;
  return [...DESKTOP_FROM].reverse().find((width) => width <= wanted) ?? 0;
}

/** The margin of the one-column layout on a tablet and on a phone. */
export const MARGIN = { 744: 24, 390: 16 } as const;
const MIN_SHRINK = 0.6;
const MIN_TEXT = 14;
const BUTTON_TEXT = { s: 14, m: 16, l: 18 } as const;

/** The size in px of the smallest text a shape holds, buttons included; Infinity with none. */
function smallestText(shape: Shape): number {
  let smallest = Infinity;
  for (const item of shape.items) {
    if (item.type === "text") smallest = Math.min(smallest, item.size);
    else if (item.type === "button") smallest = Math.min(smallest, BUTTON_TEXT[item.size]);
  }
  return smallest;
}

/**
 * How a pinned shape fits a tablet (744) or a phone (390). `shrink` scales it as it is, when that
 * leaves at least 60% of it and its smallest text at 14 px or more. Otherwise the items `reflow`
 * into one column. A sphere always shrinks: it keeps its ratio.
 */
export function narrowMode(shape: Shape, width: 390 | 744): "shrink" | "reflow" {
  if (shape.type === "sphere") return "shrink";
  const scale = Math.min(1, (width - MARGIN[width] * 2) / shape.w);
  return scale >= MIN_SHRINK && smallestText(shape) * scale >= MIN_TEXT ? "shrink" : "reflow";
}

export function moveShape(shape: Shape, dx: number, dy: number, snapOn: boolean): Shape {
  return { ...shape, x: snap(shape.x + dx, snapOn), y: snap(shape.y + dy, snapOn) };
}

/** A corner of a box, or the middle of one of its sides. */
export type ResizeHandle = "nw" | "ne" | "sw" | "se" | "n" | "e" | "s" | "w";

/**
 * Drags one handle by `dx` and `dy` while the opposite corner or side stays. A side handle changes
 * only its own dimension. The moving edges snap, the
 * size stops at 96 px, and a sphere stays square: the side that changed most decides its size.
 */
export function resizeShape(
  shape: Shape,
  handle: ResizeHandle,
  dx: number,
  dy: number,
  snapOn: boolean,
): Shape {
  const across = handle.includes("e") || handle.includes("w");
  const down = handle.includes("n") || handle.includes("s");
  const east = !handle.includes("w");
  const south = !handle.includes("n");
  const fixedX = east ? shape.x : shape.x + shape.w;
  const fixedY = south ? shape.y : shape.y + shape.h;
  const side = (moved: number, fixed: number, positive: boolean) =>
    Math.min(MAX_SIZE, Math.max(MIN_SIZE, (positive ? 1 : -1) * (snap(moved, snapOn) - fixed)));
  let w = across ? side(east ? shape.x + shape.w + dx : shape.x + dx, fixedX, east) : shape.w;
  let h = down ? side(south ? shape.y + shape.h + dy : shape.y + dy, fixedY, south) : shape.h;
  if (shape.type === "sphere") {
    const wide = !down || (across && Math.abs(w - shape.w) >= Math.abs(h - shape.h));
    w = h = wide ? w : h;
  }
  return { ...shape, x: east ? fixedX : fixedX - w, y: south ? fixedY : fixedY - h, w, h };
}

/** The relative luminance of a `#rrggbb` colour, from 0 (black) to 1 (white). */
export function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => {
    const channel = parseInt(hex.slice(at, at + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The text colour that reads on `hex`: white on a dark colour, near-black on a light one. */
export const inkOn = (hex: string) => (luminance(hex) > 0.3 ? "#10131c" : "#ffffff");
