import { z } from "zod";

export const section = z.object({
  /** The giant headline behind the object. */
  heading: z.string().min(1).max(24),
  eyebrow: z.string().min(1).max(60).optional(),
  body: z.string().min(1).max(300).optional(),
  /** Where the object settles on wide screens. It is centred on narrow ones. */
  align: z.enum(["left", "center", "right"]).default("center"),
  /** Degrees the object has turned by here, counted from the start, so 360 is a full turn. */
  turn: z.number().min(-720).max(720).default(0),
  /** Background colour from the theme. */
  tone: z.enum(["default", "accent"]).default("default"),
});

export const schema = z.object({
  model: z.object({ assetId: z.string().min(1).max(100) }).optional(),
  /** One headline each, in order. The object covers the screen between two of them. */
  sections: z.array(section).max(6).default([]),
  /** How large the object grows to fill the screen while the headline changes. */
  cover: z.number().min(1.5).max(5).default(3.4),
  /** Share of each move spent settled on a section. */
  hold: z.number().min(0).max(1).default(0.3),
  smoothing: z.enum(["low", "medium", "high"]).default("medium"),
  fallbacks: z
    .object({
      /** Show the model's poster image where there is no 3D. */
      poster: z.boolean().default(true),
      /** Under reduced motion, cut between sections in 3D instead of showing the still fallback. */
      reducedMotionCut: z.boolean().default(true),
    })
    .default({ poster: true, reducedMotionCut: true }),
});

export type Props = z.infer<typeof schema>;
export type Section = z.infer<typeof section>;
