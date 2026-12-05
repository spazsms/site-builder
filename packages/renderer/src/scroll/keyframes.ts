/** Share of a segment spent parked, split across its two ends. */
export const DEFAULT_HOLD = 0.3;

export type Pose<P> = { [K in keyof P]: number | readonly number[] };

export interface Frame<P> {
  pose: P;
  /** Overrides the default hold at this frame, 0 to 1. */
  hold?: number;
}

export interface KeyframeOptions {
  hold?: number;
  ease?: (t: number) => number;
  /** Cuts to the nearest frame instead of moving: the reduced-motion behaviour. */
  snap?: boolean;
}

/** Clamps to 0..1. Anything that is not a number becomes 0. */
export const clamp01 = (value: number) => (value > 0 ? Math.min(value, 1) : 0);

export function smoothstep(t: number): number {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

const mix = (a: number, b: number, t: number) => a * (1 - t) + b * t;

/**
 * The pose at a scroll progress of 0..1, with the frames spread evenly and a pause at each one.
 * `index` is the unpaused position between frames, such as 1.5 halfway from frame 1 to frame 2.
 */
export function keyframes<P extends Pose<P>>(
  progress: number,
  frames: readonly Frame<P>[],
  { hold = DEFAULT_HOLD, ease = smoothstep, snap = false }: KeyframeOptions = {},
): { pose: P; index: number } {
  if (frames.length === 0) throw new Error("keyframes needs at least one frame");
  const index = clamp01(progress) * (frames.length - 1);
  if (snap) {
    const nearest = Math.round(index);
    return { pose: { ...frames[nearest]!.pose }, index: nearest };
  }
  const from = Math.max(0, Math.min(Math.floor(index), frames.length - 2));
  const a = frames[from]!;
  const b = frames[from + 1] ?? a;
  const parkedStart = clamp01(a.hold ?? hold) / 2;
  const moving = 1 - parkedStart - clamp01(b.hold ?? hold) / 2;
  const local = index - from;
  // With no room left to move, cut halfway.
  const t = moving > 0 ? ease(clamp01((local - parkedStart) / moving)) : Math.round(local);

  const pose: Record<string, number | number[]> = {};
  for (const [key, start] of Object.entries<number | readonly number[]>(a.pose)) {
    const end = (b.pose as Record<string, number | readonly number[]>)[key]!;
    pose[key] =
      typeof start === "number"
        ? mix(start, end as number, t)
        : start.map((value, i) => mix(value, (end as readonly number[])[i]!, t));
  }
  return { pose: pose as P, index };
}
