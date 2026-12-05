import { z } from "zod";
import { LinkSchema } from "../link";

export const schema = z.object({
  eyebrow: z.string().min(1).max(60).optional(),
  /** The page's h1. */
  title: z.string().min(1).max(120).optional(),
  body: z.string().min(1).max(300).optional(),
  actions: z.array(LinkSchema).max(2).default([]),
  /** Decorative image layers, back to front. A deeper layer (nearer 1) moves further. */
  layers: z
    .array(z.object({ assetId: z.string().min(1).max(100), depth: z.number().min(0).max(1) }))
    .max(6)
    .default([]),
});

export type Props = z.infer<typeof schema>;
