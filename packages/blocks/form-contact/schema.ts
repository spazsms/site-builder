import { HONEYPOT_FIELD } from "@site-builder/contract";
import { z } from "zod";

const field = z.object({
  /** The key in the submission: letters, digits, `_` and `-`, at most 64 (the contract's limit). */
  name: z
    .string()
    .regex(/^[A-Za-z][A-Za-z0-9_-]{0,63}$/, "Start with a letter; letters, digits, _ and - only")
    .refine((name) => name !== HONEYPOT_FIELD, `"${HONEYPOT_FIELD}" is kept for spam protection`),
  label: z.string().min(1).max(60),
  type: z.enum(["text", "email", "textarea"]).default("text"),
  required: z.boolean().default(false),
});

export const schema = z.object({
  /** Which form the submission belongs to in Submissions. Same rule as the contract's form id. */
  formId: z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,100}$/, "Letters, digits, _ and - only")
    .default("contact"),
  heading: z.string().min(1).max(80).optional(),
  fields: z
    .array(field)
    .max(12)
    .refine((fields) => new Set(fields.map((f) => f.name)).size === fields.length, {
      message: "Every field needs its own name",
    })
    .default([]),
  submitLabel: z.string().min(1).max(40).default("Send"),
  successMessage: z.string().min(1).max(200).default("Thanks, your message was sent."),
});

export type Props = z.infer<typeof schema>;
