import type { FillResult } from "@site-builder/contract";
import type { Shape } from "@site-builder/schema";
import { applyFill } from "./fill";
import { MARGIN, snap } from "./geometry";

/**
 * The template library: whole pages made of ordinary shapes. What a shape holds is placed by the
 * same layouts as an answer of the prompt box, so a template cannot put an item outside its shape.
 * The places are the design's, on a 960 px page.
 */

export const TEMPLATES = [
  { id: "turntable", name: "Turntable", tag: "3D", about: "A product visitors can spin" },
  { id: "apart", name: "Taken apart", tag: "3D", about: "Parts separate to show what is inside" },
  { id: "sideways", name: "Sideways", tag: "Scroll", about: "A row of panels that scrolls across" },
  {
    id: "stack",
    name: "Card stack",
    tag: "Scroll",
    about: "Sections pin and pile up as you scroll",
  },
  { id: "tiles", name: "Tiles", tag: "Layout", about: "Mixed sizes locked to one grid" },
  { id: "split", name: "Split", tag: "Layout", about: "Words on one side, product on the other" },
] as const;

export type TemplateId = (typeof TEMPLATES)[number]["id"];

type Layout = Extract<FillResult, { kind: "layout" }>;
type Content = Partial<Layout> & Pick<Layout, "layout" | "name">;

const PANELS = [
  { heading: "Kitchen", text: "On the shelf, above the steam" },
  { heading: "Bike", text: "Clipped to the handlebar" },
  { heading: "Desk", text: "Next to the cold coffee" },
  { heading: "Shower", text: "Hanging from its loop" },
];

const HERO: Content = {
  layout: "hero",
  name: "Headline",
  title: "Small enough to lose.\nLoud enough to find.",
  body: "A pocket speaker with a loop on top, made for places speakers do not usually go.",
  button: "Pre-order Mote",
};
const VIEWER: Content = { layout: "viewer", name: "Product viewer" };
const PARTS: Content = { layout: "parts", name: "Exploded view" };
const COLOUR: Content = {
  layout: "colour",
  name: "Colour picker",
  title: "Pick your colour",
  colors: [
    { name: "Ember", hex: "#D4440F" },
    { name: "Tide", hex: "#2747C7" },
    { name: "Moss", hex: "#2F6B4F" },
    { name: "Chalk", hex: "#C9C6BC" },
  ],
  fill: "match",
};
const FORM: Content = {
  layout: "form",
  name: "Sign-up form",
  title: "Hear it first",
  button: "Join the list",
};
const TRACK: Content = { layout: "track", name: "Sideways gallery", panels: PANELS };
const STACK: Content = { layout: "stack", name: "Card stack", panels: PANELS };

type Part = [Content, type: "rect" | "sphere", x: number, y: number, w: number, h: number];

const PAGES: Record<TemplateId, Part[]> = {
  turntable: [
    [HERO, "rect", 24, 24, 504, 384],
    [VIEWER, "sphere", 552, 24, 384, 384],
    [COLOUR, "rect", 24, 432, 912, 264],
  ],
  apart: [
    [PARTS, "rect", 24, 24, 912, 480],
    [HERO, "rect", 24, 528, 456, 336],
    [FORM, "rect", 504, 528, 432, 336],
  ],
  sideways: [
    [HERO, "rect", 24, 24, 912, 360],
    [TRACK, "rect", 24, 408, 912, 408],
  ],
  stack: [
    [HERO, "rect", 24, 24, 432, 552],
    [STACK, "rect", 480, 24, 456, 552],
  ],
  tiles: [
    [{ ...VIEWER, fill: "#F3D3C4" }, "rect", 24, 24, 456, 432],
    [{ ...HERO, fill: "#10131C" }, "rect", 504, 24, 432, 336],
    [COLOUR, "rect", 504, 384, 432, 264],
    [{ ...FORM, fill: "#E9EDF4" }, "rect", 24, 480, 456, 312],
    [TRACK, "rect", 504, 672, 432, 264],
  ],
  split: [
    [HERO, "rect", 24, 24, 444, 672],
    [VIEWER, "rect", 492, 24, 444, 672],
  ],
};

/** The shapes of a template on a page `width` px wide. A narrow page takes them one below another. */
export function templateShapes(id: TemplateId, width: number, newId: () => string): Shape[] {
  const margin = MARGIN[744];
  const room = width - 2 * margin;
  const k = room / 912;
  const down = (n: number) => Math.floor(n / 24) * 24;
  let low = margin;
  return PAGES[id].map(([content, type, x, y, w, h]) => {
    if (k > 1) {
      const left = margin + (x - margin) * k;
      if (type === "sphere") x = snap(left + (w * k - w) / 2, true);
      else [x, w] = [snap(left, true), down(w * k)];
    }
    if (k < 0.98) {
      if (type === "sphere") {
        w = h = Math.min(w, down(room));
        x = snap((width - w) / 2, true);
      } else [x, w, h] = [margin, down(room), Math.min(h, 432)];
      y = low;
      low += h + margin;
    }
    const empty: Shape = {
      id: newId(),
      type,
      name: content.name,
      x,
      y,
      w,
      h,
      pinned: true,
      fill: null,
      points: [],
      items: [],
    };
    const answer: Layout = {
      kind: "layout",
      title: "",
      body: "",
      button: null,
      assetId: null,
      panels: [],
      colors: [],
      fill: null,
      ...content,
    };
    return applyFill(empty, answer, newId);
  });
}
