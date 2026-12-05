import type { MotionLevel } from "@site-builder/renderer";
import { useEffect, useEffectEvent, type RefObject } from "react";

export type Motion = typeof import("./motion-lib");

export interface Reveal {
  /** Starts the animation and returns what stops it. */
  play: (motion: Motion) => () => void;
  /** Puts the element back as it was rendered. */
  restore: () => void;
}

/**
 * Animates an element the first time it scrolls into view. `prepare` hides or rewinds it. Nothing
 * happens at the `off` level, or for an element already on screen, which would flash if hidden.
 * `version` restarts the effect when the content changes.
 */
export function useReveal(
  ref: RefObject<HTMLElement | null>,
  level: MotionLevel,
  version: string,
  prepare: (element: HTMLElement) => Reveal,
): void {
  const begin = useEffectEvent(prepare);

  useEffect(() => {
    const element = ref.current;
    if (!element || level === "off") return;
    if (element.getBoundingClientRect().top < window.innerHeight) return;
    let stopped = false;
    let cleanup: (() => void) | undefined;
    import("./motion-lib")
      .then((motion) => {
        if (stopped) return;
        const reveal = begin(element);
        let stop: (() => void) | undefined;
        const unwatch = motion.inView(element, () => {
          stop = reveal.play(motion);
        });
        cleanup = () => {
          unwatch();
          stop?.();
          reveal.restore();
        };
      })
      // The content is already readable without the animation.
      .catch((error: unknown) => console.warn("Animation is unavailable", error));
    return () => {
      stopped = true;
      cleanup?.();
    };
  }, [ref, level, version]);
}
