import type { z } from "zod";
import { milestone } from "./scene-journey/schema";
import { station } from "./scene-orbit/schema";

/** A stop the camera parks at while the visitor scrolls a scene block. */
export interface Viewpoint {
  label: string;
  /** Where the stop sits along the section's scroll track, 0 at its start and 1 at its end. */
  progress: number;
}

const labelsOf = (props: Record<string, unknown>, key: string): string[] => {
  const list = props[key];
  if (!Array.isArray(list)) return [];
  return list.map((item: unknown, index) => {
    const label = (item as { label?: unknown } | null)?.label;
    return typeof label === "string" && label ? label : `Viewpoint ${index + 1}`;
  });
};

/**
 * The viewpoints of a section, in scroll order: a `scene.orbit`'s stations or a `scene.journey`'s
 * milestones. Other blocks have none. The stops are spread evenly along the track, as the scene
 * blocks do (`index = progress * (stops - 1)`).
 */
export function viewpointsOf(section: {
  type: string;
  props: Record<string, unknown>;
}): Viewpoint[] {
  const labels =
    section.type === "scene.orbit"
      ? labelsOf(section.props, "stations")
      : section.type === "scene.journey"
        ? labelsOf(section.props, "milestones")
        : [];
  return labels.map((label, index) => ({
    label,
    progress: labels.length > 1 ? index / (labels.length - 1) : 0,
  }));
}

/**
 * The viewpoint the camera is parked at for a scroll progress, or null while it moves between two.
 * `hold` is the share of each move spent parked (the block's `hold` prop), split across both ends.
 */
export function parkedAt(progress: number, count: number, hold = 0.3): number | null {
  if (count === 0) return null;
  const position = Math.min(Math.max(progress, 0), 1) * (count - 1);
  const nearest = Math.round(position);
  return Math.abs(position - nearest) <= hold / 2 ? nearest : null;
}

/** The list prop that holds a block's viewpoints, and the schema of one entry. Null for other blocks. */
export function viewpointListOf(type: string): { key: string; schema: z.ZodType } | null {
  if (type === "scene.orbit") return { key: "stations", schema: station };
  if (type === "scene.journey") return { key: "milestones", schema: milestone };
  return null;
}
