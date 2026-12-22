import { ShapeSchema, ThemeSchema } from "@site-builder/schema";
import type { Item } from "@site-builder/schema";
import { z } from "zod";

// "Ask Claude": what the studio sends for one shape and what it gets back (docs/v2/phase-11.md).
// Nothing here places anything: the studio's `applyFill` decides where the content goes.

const hex = ThemeSchema.shape.colors.shape.bg;
const line = z.string().max(200);
const paragraph = z.string().max(2000);

const ITEM_TYPES = [
  "text",
  "button",
  "image",
  "gif",
  "video",
  "pdf",
  "object",
  "slider",
  "swatches",
  "field",
  "track",
  "stack",
] as const satisfies readonly Item["type"][];

export const FillRequestSchema = z.object({
  prompt: z.string().trim().min(1).max(1000),
  shape: z.object({
    type: ShapeSchema.shape.type,
    w: z.number().positive(),
    h: z.number().positive(),
    items: z
      .array(z.object({ type: z.enum(ITEM_TYPES), text: z.string().max(10_000).optional() }))
      .max(100),
  }),
  theme: ThemeSchema,
  assets: z
    .array(
      z.object({
        id: z.string().min(1).max(100),
        kind: z.enum(["model", "image", "gif", "video", "pdf"]),
        name: line,
      }),
    )
    .max(50),
});

export const FillResultSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("layout"),
    layout: z.enum(["hero", "viewer", "parts", "colour", "form", "track", "stack"]),
    name: line,
    title: line,
    body: paragraph,
    button: line.nullable(),
    assetId: z.string().max(100).nullable(),
    panels: z.array(z.object({ heading: line, text: paragraph })).max(20),
    colors: z.array(z.object({ name: line, hex })).max(20),
    fill: z.union([hex, z.literal("match")]).nullable(),
  }),
  z.object({ kind: z.literal("fill"), fill: z.union([hex, z.literal("match")]).nullable() }),
  z.object({ kind: z.literal("add"), item: z.enum(["text", "button"]), text: line }),
  z.object({ kind: z.literal("unsupported"), reason: line }),
]);

export type FillRequest = z.infer<typeof FillRequestSchema>;
export type FillResult = z.infer<typeof FillResultSchema>;
