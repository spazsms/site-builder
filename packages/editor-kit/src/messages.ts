import { SiteDocumentSchema } from "@site-builder/schema";
import { z } from "zod";

const sectionId = z.string().min(1).max(100);

/** Every message travels inside this envelope, so unrelated `postMessage` traffic is ignored. */
export const CHANNEL = "site-builder";
const envelope = <T extends z.ZodType>(message: T) =>
  z.object({ channel: z.literal(CHANNEL), message });

/** Studio to preview. */
export const HostMessageSchema = z.discriminatedUnion("type", [
  /** The document to render. */
  z.object({ type: z.literal("doc"), doc: SiteDocumentSchema }),
  /** Show this page of the document. */
  z.object({ type: z.literal("page"), pageId: sectionId }),
  /** Outline this section, or none. */
  z.object({ type: z.literal("select"), sectionId: sectionId.nullable() }),
  /** Scroll to a point inside a section: progress 0 is its start, 1 its end. */
  z.object({ type: z.literal("scrollTo"), sectionId, progress: z.number().min(0).max(1) }),
  z.object({ type: z.literal("flags"), reducedMotion: z.boolean(), noWebgl: z.boolean() }),
  /** Orbit mode for one scene section, or off. */
  z.object({ type: z.literal("orbit"), sectionId: sectionId.nullable() }),
  /** Ask for the camera of a scene section; the preview answers with `camera`. */
  z.object({ type: z.literal("capture"), sectionId }),
  /** Ask for a picture of a scene section as it is drawn now; the preview answers with `poster`. */
  z.object({ type: z.literal("capturePoster"), sectionId }),
  /** Play mode: a click follows its link, opens its modal and sends nothing to the studio, instead of selecting. */
  z.object({ type: z.literal("play"), on: z.boolean() }),
]);

const coordinate = z.number().min(-100).max(100);
const world = z.number().min(-1000).max(1000);
/**
 * A scene section's camera: angles around a target in the units and limits of a `scene.orbit`
 * station, where the camera is in the world, and for a `scene.journey` how far the object is along
 * its route (0 to 1).
 */
export const CameraSchema = z.object({
  az: z.number().min(-3600).max(3600),
  polar: z.number().min(1).max(179),
  radius: z.number().min(0.5).max(100),
  target: z.tuple([coordinate, coordinate, coordinate]),
  position: z.tuple([world, world, world]),
  u: z.number().min(0).max(1).optional(),
});

/** Preview to studio. */
export const PreviewMessageSchema = z.discriminatedUnion("type", [
  /** The preview is listening: the studio answers with `doc`, `flags` and `select`. */
  z.object({ type: z.literal("ready") }),
  /** The visitor clicked a section. */
  z.object({ type: z.literal("select"), sectionId: sectionId.nullable() }),
  /** How far the page is scrolled through the selected section: 0 at its start, 1 at its end. */
  z.object({ type: z.literal("scroll"), sectionId, progress: z.number().min(0).max(1) }),
  /** The answer to `capture`: where the section's camera is, rounded to what a person would type. */
  z.object({ type: z.literal("camera"), sectionId, camera: CameraSchema }),
  /** The answer to `capturePoster`: a WebP of the section's 3D view, or null if nothing is drawn to read. */
  z.object({ type: z.literal("poster"), sectionId, image: z.instanceof(Blob).nullable() }),
]);

export const HostEnvelopeSchema = envelope(HostMessageSchema);
export const PreviewEnvelopeSchema = envelope(PreviewMessageSchema);

export type Camera = z.infer<typeof CameraSchema>;
export type HostMessage = z.infer<typeof HostMessageSchema>;
export type PreviewMessage = z.infer<typeof PreviewMessageSchema>;
