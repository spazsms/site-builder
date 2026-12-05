import { z } from "zod";
import { LinkSchema } from "../link";

export const schema = z.object({
  text: z.string().min(1).max(200).optional(),
  links: z.array(LinkSchema).max(12).default([]),
});

export type Props = z.infer<typeof schema>;
