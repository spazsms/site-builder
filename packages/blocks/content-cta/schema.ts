import { z } from "zod";
import { LinkSchema } from "../link";

export const schema = z.object({
  heading: z.string().min(1).max(80).optional(),
  body: z.string().min(1).max(240).optional(),
  actions: z.array(LinkSchema).max(2).default([]),
});

export type Props = z.infer<typeof schema>;
