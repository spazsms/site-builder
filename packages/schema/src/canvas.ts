import { z } from "zod";
import { hexColor, id, LinkUrlSchema, MAX_PROP_TEXT } from "./primitives";

/** The fonts that the site serves itself; a text with `null` uses the theme's font. */
export const FONT_NAMES = [
  "Geist",
  "Unbounded",
  "Funnel Display",
  "Fraunces",
  "Caveat",
  "JetBrains Mono",
] as const;

/** The id of a shape, item, panel or modal. Same rule as a form id, since a shape can be a form. */
const canvasId = z.string().regex(/^[A-Za-z0-9_-]{1,100}$/, "Letters, digits, _ and - only");
const MAX_COORDINATE = 20_000;
const coordinate = z.number().min(-MAX_COORDINATE).max(MAX_COORDINATE);
const length = z.number().min(1).max(MAX_COORDINATE);
// Names and labels may be empty, so clearing a field while typing does not stop the autosave.
const label = z.string().max(200);
const assetId = id.nullable();

/** What a click does. The target may be missing: the renderer then shows the item disabled. */
export const ActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("none") }),
  z.object({ type: z.literal("page"), pageId: id }),
  z.object({ type: z.literal("modal"), modalId: id }),
  z.object({ type: z.literal("link"), href: LinkUrlSchema }),
  z.object({ type: z.literal("shape"), shapeId: id }),
  /** Sends the form of the shape that the item is in. */
  z.object({ type: z.literal("form") }),
  /** In a modal only. */
  z.object({ type: z.literal("close") }),
]);

export const PanelSchema = z.object({
  id: canvasId,
  heading: label,
  text: z.string().max(MAX_PROP_TEXT),
  assetId,
  bg: hexColor,
  fg: hexColor,
});

/** Position and size in px, relative to the shape that the item is in. */
const base = { id: canvasId, x: coordinate, y: coordinate, w: length, h: length };

export const ItemSchema = z.discriminatedUnion("type", [
  z.object({
    ...base,
    type: z.literal("text"),
    role: z.enum(["title", "subtitle", "body"]),
    text: z.string().max(MAX_PROP_TEXT),
    font: z.enum(FONT_NAMES).nullable(),
    size: z.number().min(8).max(200),
    color: hexColor.nullable(),
    align: z.enum(["left", "center", "right"]),
    wrap: z.boolean(),
    action: ActionSchema,
  }),
  z.object({
    ...base,
    type: z.literal("button"),
    label,
    look: z.enum(["filled", "outline", "link"]),
    size: z.enum(["s", "m", "l"]),
    bg: hexColor.nullable(),
    fg: hexColor.nullable(),
    radius: z.number().min(0).max(28),
    action: ActionSchema,
  }),
  z.object({
    ...base,
    type: z.enum(["image", "gif"]),
    assetId,
    alt: z.string().max(1000),
    action: ActionSchema,
  }),
  z.object({ ...base, type: z.enum(["video", "pdf"]), assetId, label, action: ActionSchema }),
  z.object({
    ...base,
    type: z.literal("object"),
    assetId,
    posterId: assetId,
    label,
    mode: z.enum(["turn", "parts"]),
  }),
  z.object({ ...base, type: z.literal("slider"), objectId: id, label }),
  z.object({
    ...base,
    type: z.literal("swatches"),
    objectId: id,
    colors: z.array(z.object({ name: label, hex: hexColor })).max(20),
  }),
  z.object({
    ...base,
    type: z.literal("field"),
    /** The key of the value in a form submission. */
    name: z
      .string()
      .regex(/^[A-Za-z][A-Za-z0-9_-]{0,63}$/, "Start with a letter; letters, digits, _ and - only"),
    label,
    input: z.enum(["email", "text"]),
    required: z.boolean(),
  }),
  z.object({ ...base, type: z.enum(["track", "stack"]), panels: z.array(PanelSchema).max(20) }),
]);

export const ShapeSchema = z.object({
  ...base,
  type: z.enum(["rect", "sphere", "free", "sketch", "loose"]),
  name: label,
  /** False: the shape floats over the page while it scrolls. */
  pinned: z.boolean(),
  /** `match` is a tint of the chosen swatch; null is transparent. */
  fill: z.union([hexColor, z.literal("match")]).nullable(),
  /** The outline of a `free` or `sketch` shape, from 0 to 1 of its size; empty for the others. */
  points: z.array(z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)])).max(200),
  /** Array order is paint order, for shapes too. */
  items: z.array(ItemSchema).max(100),
});

export const FrameSchema = z.object({
  w: length,
  h: length,
  shapes: z.array(ShapeSchema).max(200),
});

export const ModalSchema = z.object({ id: canvasId, name: label, frame: FrameSchema });

export type FontName = (typeof FONT_NAMES)[number];
export type Action = z.infer<typeof ActionSchema>;
export type Panel = z.infer<typeof PanelSchema>;
export type Item = z.infer<typeof ItemSchema>;
export type Shape = z.infer<typeof ShapeSchema>;
export type Frame = z.infer<typeof FrameSchema>;
export type Modal = z.infer<typeof ModalSchema>;
