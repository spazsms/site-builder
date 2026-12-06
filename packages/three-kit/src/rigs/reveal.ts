import { keyframes, type Frame } from "@site-builder/renderer";
import { damp } from "../damp.ts";

export type RevealAlign = "left" | "center" | "right";

export interface RevealSection {
  /** Where the object settles across the headline. */
  align: RevealAlign;
  /** Degrees around the vertical axis. Cumulative, so 360 is a full turn. */
  turn: number;
}

export interface RevealPose {
  /** Sideways, as a share of half the visible width: -1 is the left edge, 1 the right. */
  x: number;
  turn: number;
  scale: number;
}

const ALIGN_X = { left: -0.45, center: 0, right: 0.45 } as const;
/** Share of the move spent parked while the object covers the screen. */
const COVER_HOLD = 0.1;

/**
 * The poses to scroll through: each section settled, with a cover pose between neighbours where
 * the object swells to hide the swap. With `snap` there are no cover poses: cuts only.
 */
export function revealFrames(
  sections: readonly RevealSection[],
  cover: number,
  snap = false,
): Frame<RevealPose>[] {
  return sections.flatMap((section, index): Frame<RevealPose>[] => {
    const settled = { pose: { x: ALIGN_X[section.align], turn: section.turn, scale: 1 } };
    const next = sections[index + 1];
    if (!next || snap) return [settled];
    const pose = { x: 0, turn: (section.turn + next.turn) / 2, scale: cover };
    return [settled, { pose, hold: COVER_HOLD }];
  });
}

/** Where the object should be at a scroll progress of 0..1. */
export function revealGoal(
  progress: number,
  sections: readonly RevealSection[],
  options: { cover: number; hold?: number; snap?: boolean },
): { pose: RevealPose; index: number } {
  const { cover, ...rest } = options;
  return keyframes(progress, revealFrames(sections, cover, options.snap), rest);
}

export function dampReveal(
  current: RevealPose,
  goal: RevealPose,
  delta: number,
  rate: number,
): RevealPose {
  return {
    x: damp(current.x, goal.x, delta, rate),
    turn: damp(current.turn, goal.turn, delta, rate),
    scale: damp(current.scale, goal.scale, delta, rate),
  };
}
