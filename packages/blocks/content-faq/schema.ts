import { z } from "zod";

export const schema = z.object({
  heading: z.string().min(1).max(80).optional(),
  intro: z.string().min(1).max(240).optional(),
  items: z
    .array(z.object({ question: z.string().min(1).max(160), answer: z.string().min(1).max(800) }))
    .max(20)
    .default([]),
});

export type Props = z.infer<typeof schema>;
