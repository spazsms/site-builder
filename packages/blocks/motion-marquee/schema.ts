import { z } from "zod";

export const schema = z.object({
  /** Names the strip for screen readers. */
  label: z.string().min(1).max(60).optional(),
  items: z.array(z.string().min(1).max(60)).max(20).default([]),
});

export type Props = z.infer<typeof schema>;
