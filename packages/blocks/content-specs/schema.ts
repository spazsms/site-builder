import { z } from "zod";

export const schema = z.object({
  heading: z.string().min(1).max(80).optional(),
  intro: z.string().min(1).max(240).optional(),
  rows: z
    .array(z.object({ label: z.string().min(1).max(60), value: z.string().min(1).max(120) }))
    .max(40)
    .default([]),
  note: z.string().min(1).max(200).optional(),
});

export type Props = z.infer<typeof schema>;
