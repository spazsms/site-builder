/** Camera smoothing settings as damping rates: a higher rate follows the scroll more closely. */
export const SMOOTHING = { low: 10, medium: 6, high: 3 } as const;

export type Smoothing = keyof typeof SMOOTHING;

/** Moves `current` towards `goal` by the same amount per second at any frame rate. */
export function damp(current: number, goal: number, delta: number, rate: number): number {
  return current + (goal - current) * (1 - Math.exp(-rate * delta));
}
