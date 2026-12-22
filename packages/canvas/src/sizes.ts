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
