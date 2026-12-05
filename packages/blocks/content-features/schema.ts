import { z } from "zod";

export const schema = z.object({
  heading: z.string().min(1).max(80).optional(),
  intro: z.string().min(1).max(240).optional(),
  items: z
    .array(z.object({ title: z.string().min(1).max(60), body: z.string().min(1).max(240) }))
    .max(12)
    .default([]),
});

export type Props = z.infer<typeof schema>;
