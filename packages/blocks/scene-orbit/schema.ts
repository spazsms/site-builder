import { z } from "zod";

const coordinate = z.number().min(-100).max(100);

export const station = z.object({
  /** Degrees around the model, 0 in front. Cumulative, so 360 is a full turn. */
  az: z.number().min(-3600).max(3600),
  /** Degrees down from straight above. */
  polar: z.number().min(1).max(179),
  radius: z.number().min(0.5).max(100),
  target: z.tuple([coordinate, coordinate, coordinate]),
  /** Where the text card sits on wide screens. */
  side: z.enum(["left", "right"]),
  label: z.string().min(1).max(40),
  eyebrow: z.string().min(1).max(60).optional(),
  heading: z.string().min(1).max(80).optional(),
  body: z.string().min(1).max(300).optional(),
});

export const schema = z.object({
  model: z.object({ assetId: z.string().min(1).max(100) }).optional(),
  /** Share of each move spent parked at a station. */
  hold: z.number().min(0).max(1).default(0.3),
  smoothing: z.enum(["low", "medium", "high"]).default("medium"),
  fallbacks: z
    .object({
      /** Show the model's poster image where there is no 3D. */
      poster: z.boolean().default(true),
      /** Under reduced motion, cut between stations in 3D instead of showing the still fallback. */
      reducedMotionCut: z.boolean().default(true),
    })
    .default({ poster: true, reducedMotionCut: true }),
  stations: z.array(station).max(12).default([]),
});

export type Props = z.infer<typeof schema>;
export type Station = z.infer<typeof station>;
