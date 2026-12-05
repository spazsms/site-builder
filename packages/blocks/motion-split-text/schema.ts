import { z } from "zod";

export const schema = z.object({
  /** Shown as a large h2. */
  text: z.string().min(1).max(200).optional(),
});

export type Props = z.infer<typeof schema>;
