/** A named size, in px. The design's lists of them are data here, so the studio and its tests share one copy. */
export interface SizeTemplate {
  name: string;
  w: number;
  h: number;
}

/** The width of a new page, and its height until its shapes need more. */
export const DEFAULT_PAGE_SIZE = { w: 960, h: 1200 } as const;
/** A new modal: "No template". */
export const DEFAULT_MODAL_SIZE = { w: 480, h: 360 } as const;

export const PAGE_SIZES: readonly SizeTemplate[] = [
  { name: "Desktop", w: 1440, h: 1024 },
  { name: "Laptop", w: 1280, h: 832 },
  { name: "Tablet", w: 744, h: 1133 },
  { name: "Phone", w: 390, h: 844 },
];

export const MODAL_SIZES: readonly SizeTemplate[] = [
  { name: "Message", w: 384, h: 240 },
  { name: "Form", w: 480, h: 528 },
  { name: "Showcase", w: 768, h: 528 },
  { name: "Tall", w: 360, h: 648 },
];

const SPHERE_SIZES: readonly SizeTemplate[] = [
  { name: "Small", w: 144, h: 144 },
  { name: "Medium", w: 240, h: 240 },
  { name: "Large", w: 384, h: 384 },
  { name: "Extra large", w: 576, h: 576 },
];

/** The side margin of a page, which a template that spans the page leaves free. */
export const PAGE_MARGIN = 24;
const MIN_TEMPLATE = 144;
const onGrid = (n: number) => Math.floor(n / 24) * 24;

/**
 * The size templates for a shape on a page or modal of this size. A template wider than the room
 * between the margins is not offered, nor one taller than a modal, nor one under 144 px wide.
 * Widths and heights are on the 24 px grid.
 */
export function shapeSizes(
  frame: { w: number; h: number },
  modal: boolean,
  type: "rect" | "sphere" | "free",
): SizeTemplate[] {
  const full = onGrid(frame.w - 2 * PAGE_MARGIN);
  const low = modal ? onGrid(frame.h - PAGE_MARGIN) : Infinity;
  const video = Math.min(768, full);
  const list: readonly SizeTemplate[] =
    type === "sphere"
      ? SPHERE_SIZES
      : [
          { name: "Hero", w: full, h: 384 },
          { name: "Banner", w: full, h: 144 },
          { name: "Half", w: onGrid((full - PAGE_MARGIN) / 2), h: 288 },
          { name: "Card", w: 288, h: 360 },
          { name: "Square", w: 288, h: 288 },
          { name: "Video", w: video, h: onGrid((video * 9) / 16 + 12) },
          { name: "Portrait", w: 216, h: 384 },
        ];
  return list.filter((q) => q.w <= full && q.h <= low && q.w >= MIN_TEMPLATE);
}
