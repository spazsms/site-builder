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
]);

/** Preview to studio. */
export const PreviewMessageSchema = z.discriminatedUnion("type", [
  /** The preview is listening: the studio answers with `doc`, `flags` and `select`. */
  z.object({ type: z.literal("ready") }),
  /** The visitor clicked a section. */
  z.object({ type: z.literal("select"), sectionId: sectionId.nullable() }),
  /** How far the page is scrolled through the selected section: 0 at its start, 1 at its end. */
  z.object({ type: z.literal("scroll"), sectionId, progress: z.number().min(0).max(1) }),
]);

export const HostEnvelopeSchema = envelope(HostMessageSchema);
export const PreviewEnvelopeSchema = envelope(PreviewMessageSchema);

export type HostMessage = z.infer<typeof HostMessageSchema>;
export type PreviewMessage = z.infer<typeof PreviewMessageSchema>;
