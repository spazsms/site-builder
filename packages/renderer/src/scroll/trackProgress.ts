import { clamp01 } from "./keyframes";

/**
 * How far a tall scroll track with a sticky stage has been scrolled, 0..1.
 * `top` and `height` come from the track's bounding box; `viewport` is the window height.
 */
export function trackProgress(top: number, height: number, viewport: number): number {
  const span = height - viewport;
  return span > 0 ? clamp01(-top / span) : 0;
}
