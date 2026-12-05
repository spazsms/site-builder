import { useEffect } from "react";

/**
 * Lenis smooth scrolling of the window. It moves the native scroll position, so `scroll` listeners
 * such as `useScrollProgress` need no wiring to it. Loaded only when it is wanted.
 */
export function useSmoothScroll(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;
    let stopped = false;
    let destroy: (() => void) | undefined;
    import("lenis")
      .then(({ default: Lenis }) => {
        if (stopped) return;
        const lenis = new Lenis({ autoRaf: true });
        destroy = () => lenis.destroy();
      })
      // Native scrolling still works without it.
      .catch((error: unknown) => console.warn("Smooth scrolling is unavailable", error));
    return () => {
      stopped = true;
      destroy?.();
    };
  }, [enabled]);
}
