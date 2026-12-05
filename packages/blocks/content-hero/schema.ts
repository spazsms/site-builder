import { z } from "zod";
import { LinkSchema } from "../link";

export const schema = z.object({
  eyebrow: z.string().min(1).max(60).optional(),
  /** The page's h1. */
  title: z.string().min(1).max(120).optional(),
  body: z.string().min(1).max(300).optional(),
  actions: z.array(LinkSchema).max(2).default([]),
});

export type Props = z.infer<typeof schema>;
