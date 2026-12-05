import { z } from "zod";
import { LinkSchema } from "../link";

export const schema = z.object({
  /** Shown as the link to the home page. */
  brand: z.string().min(1).max(40).optional(),
  links: z.array(LinkSchema).max(8).default([]),
});

export type Props = z.infer<typeof schema>;
