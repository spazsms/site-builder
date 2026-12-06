import { z } from "zod";

const coordinate = z.number().min(-100).max(100);

export const milestone = z.object({
  /** Where on the route the object parks, 0 at the start and 1 at the destination. */
  at: z.number().min(0).max(1),
  /** Where the text card sits on wide screens. */
  side: z.enum(["left", "right"]),
  label: z.string().min(1).max(40),
  eyebrow: z.string().min(1).max(60).optional(),
  heading: z.string().min(1).max(80).optional(),
  body: z.string().min(1).max(300).optional(),
});

export const schema = z.object({
  model: z.object({ assetId: z.string().min(1).max(100) }).optional(),
  /** Control points of the route, start to destination. The curve passes through each. */
  route: z
    .array(z.tuple([coordinate, coordinate, coordinate]))
    .min(2)
    .max(16)
    .optional(),
  /** Stops along the route, in order. Each has a text card. */
  milestones: z
    .array(milestone)
    .max(12)
    .refine((list) => list.every((m, i) => i === 0 || m.at > list[i - 1]!.at), {
      message: "Milestones must run in order along the route",
    })
    .default([]),
  /** Chase camera: distance behind the object and height above it. */
  camera: z
    .object({ back: z.number().min(0.5).max(50), up: z.number().min(-20).max(50) })
    .default({ back: 7, up: 2.5 }),
  /** Share of each move spent parked at a milestone. */
  hold: z.number().min(0).max(1).default(0.3),
  smoothing: z.enum(["low", "medium", "high"]).default("medium"),
  fallbacks: z
    .object({
      /** Show the model's poster image where there is no 3D. */
      poster: z.boolean().default(true),
      /** Under reduced motion, cut between milestones in 3D instead of showing the still fallback. */
      reducedMotionCut: z.boolean().default(true),
    })
    .default({ poster: true, reducedMotionCut: true }),
});

export type Props = z.infer<typeof schema>;
export type Milestone = z.infer<typeof milestone>;
