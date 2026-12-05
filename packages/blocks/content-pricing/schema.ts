import { z } from "zod";
import { LinkSchema } from "../link";

const plan = z.object({
  name: z.string().min(1).max(40),
  /** Free text, so the author controls the currency and period. */
  price: z.string().min(1).max(30),
  description: z.string().min(1).max(160).optional(),
  features: z.array(z.string().min(1).max(80)).max(12).default([]),
  /** A short label such as "Recommended". A plan with one is highlighted. */
  badge: z.string().min(1).max(30).optional(),
  action: LinkSchema.optional(),
});

export const schema = z.object({
  heading: z.string().min(1).max(80).optional(),
  intro: z.string().min(1).max(240).optional(),
  plans: z.array(plan).max(4).default([]),
  note: z.string().min(1).max(200).optional(),
});

export type Props = z.infer<typeof schema>;
