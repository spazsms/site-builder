import { z } from "zod";

export const schema = z.object({
  heading: z.string().min(1).max(80).optional(),
  items: z
    .array(
      z.object({
        value: z.number().int().min(0).max(1_000_000_000),
        prefix: z.string().max(8).default(""),
        suffix: z.string().max(12).default(""),
        label: z.string().min(1).max(60),
      }),
    )
    .max(6)
    .default([]),
  note: z.string().min(1).max(200).optional(),
});

export type Props = z.infer<typeof schema>;
