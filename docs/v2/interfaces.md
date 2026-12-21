# Studio v2 interfaces

Names and types that more than one step uses. Change them here first if a step needs something else.

```ts
// packages/schema/src/canvas.ts (step 2)
type Action =
  | { type: "none" }
  | { type: "page"; pageId: string }
  | { type: "modal"; modalId: string }
  | { type: "link"; href: string } // LinkUrlSchema
  | { type: "shape"; shapeId: string }
  | { type: "form" } // sends the form of the shape the button is in
  | { type: "close" }; // in a modal only

type ItemBase = { id: string; x: number; y: number; w: number; h: number }; // px, relative to the shape
type Item = ItemBase &
  (
    | {
        type: "text";
        role: "title" | "subtitle" | "body";
        text: string;
        font: FontName | null;
        size: number;
        color: string | null;
        align: "left" | "center" | "right";
        wrap: boolean;
        action: Action;
      }
    | {
        type: "button";
        label: string;
        look: "filled" | "outline" | "link";
        size: "s" | "m" | "l";
        bg: string | null;
        fg: string | null;
        radius: number;
        action: Action;
      }
    | { type: "image" | "gif"; assetId: string | null; alt: string; action: Action }
    | { type: "video" | "pdf"; assetId: string | null; label: string; action: Action }
    | {
        type: "object";
        assetId: string | null;
        posterId: string | null;
        label: string;
        mode: "turn" | "parts";
      }
    | { type: "slider"; objectId: string; label: string }
    | { type: "swatches"; objectId: string; colors: { name: string; hex: string }[] }
    | { type: "field"; name: string; label: string; input: "email" | "text"; required: boolean }
    | { type: "track" | "stack"; panels: Panel[] }
  );
type Panel = {
  id: string;
  heading: string;
  text: string;
  assetId: string | null;
  bg: string;
  fg: string;
};

type Shape = {
  id: string;
  type: "rect" | "sphere" | "free" | "sketch" | "loose";
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  pinned: boolean; // false: floats over the page while it scrolls
  fill: string | null; // a hex colour, "match" (tint of the chosen swatch) or null for transparent
  points: [number, number][]; // 0 to 1, for "free" and "sketch"; otherwise empty
  items: Item[]; // array order is paint order, for shapes too
};
type Frame = { w: number; h: number; shapes: Shape[] };
type Modal = { id: string; name: string; frame: Frame };
// Page gains `canvas?: Frame`. When it is set, `sections` is empty. SiteDocument gains `modals: Modal[]`.

// packages/schema/src/live-site.ts (step 3)
function liveSite(doc: SiteDocument): SiteDocument; // without drafts, empty items and their assets

// packages/canvas/src/geometry.ts (step 4)
function snap(value: number, on: boolean): number; // 24 px grid, else whole px
function isOnFrame(shape: Shape, frame: Frame, grows?: boolean): boolean; // defined in packages/schema (live-site.ts), re-exported; grows: a page, not a modal
function readingOrder<T extends { x: number; y: number }>(list: T[]): T[]; // by y, then x
function frameHeight(frame: Frame, min?: number): number; // grows with its shapes; the editor passes min 1200
function narrowMode(shape: Shape, width: 390 | 744): "shrink" | "reflow"; // a sphere always shrinks
function desktopFrom(w: number): 0 | 600 | 768 | 1024 | 1152 | 1280 | 1536;
function moveShape(shape: Shape, dx: number, dy: number, snapOn: boolean): Shape;
function resizeShape(
  shape: Shape,
  corner: "nw" | "ne" | "sw" | "se",
  dx: number,
  dy: number,
  snapOn: boolean,
): Shape;

// packages/canvas/src/CanvasSite.tsx (step 4)
function CanvasSite(props: {
  doc: SiteDocument;
  page: Page;
  submitForm?: SubmitForm;
  flags?: Flags;
}): ReactNode;
function FrameView(props: {
  doc: SiteDocument;
  frame: Frame;
  editing?: boolean;
  modal?: boolean; // keeps frame.h, no h1, every shape pinned, narrow layout below frame.w (no scaling down)
}): ReactNode;

// packages/contract/src/fill.ts (step 19)
type FillRequest = {
  prompt: string; // 1 to 1000 characters
  shape: {
    type: Shape["type"];
    w: number;
    h: number;
    items: { type: Item["type"]; text?: string }[];
  };
  theme: Theme;
  assets: { id: string; kind: Asset["kind"]; name: string }[]; // at most 50, from this site
};
type FillResult =
  | {
      kind: "layout";
      layout: "hero" | "viewer" | "parts" | "colour" | "form" | "track" | "stack";
      name: string;
      title: string;
      body: string;
      button: string | null;
      assetId: string | null;
      panels: { heading: string; text: string }[];
      colors: { name: string; hex: string }[];
      fill: string | null;
    }
  | { kind: "fill"; fill: string | null }
  | { kind: "add"; item: "text" | "button"; text: string }
  | { kind: "unsupported"; reason: string };
// SiteDataProvider gains: fillShape?(siteId: string, request: FillRequest, signal?: AbortSignal): Promise<FillResult>
// Studio hook: useFillShape(siteId). v2 has scripted answers only, in the memory and json-file adapters.

// packages/canvas/src/fill.ts (step 21)
function applyFill(shape: Shape, result: FillResult, newId: () => string): Shape; // places the items
```

## How a page responds to its width

Built in step 4. The frame is a CSS container, so the same stylesheet works in the studio and on the site:

- **Desktop:** from `desktopFrom(frame.w)` up, which is the smallest listed value that is at least `frame.w * 0.8` (0 when `frame.w` is 400 or less). It is never above `frame.w`: where the smallest listed value is, the largest listed value at most `frame.w * 0.8` stands in (1000 gives 768, not 1024). Between that width and `frame.w` everything scales down together, so a 1440 px page still fits a 1280 px laptop.
- **Tablet and phone:** below it, and phone below 600 px. Pinned shapes become one column in reading order. The margin is 24 px on a tablet and 16 px on a phone.
- **`shrink` or `reflow`:** `shrink` scales a shape as it is. It applies when the scale is at least 0.6 and the shape's smallest text stays at 14 px or more. Otherwise the items stack, 16 px apart inside 20 px padding, titles scale by 0.68 down to 15 px at the least, and the height follows the content. The 14 px rule is added to the design, which lets body text shrink to under 10 px.
- Spheres keep their ratio and are centred. Floating shapes shrink to at most 46% of the width.
