import { useEffect, useEffectEvent, useRef, type RefObject } from "react";
import { trackProgress } from "./trackProgress";

/**
 * Follows a track's scroll progress without re-rendering: read the returned ref in a frame loop,
 * or pass `onProgress` to update the DOM directly. The track is measured at most once per frame.
 */
export function useScrollProgress(
  trackRef: RefObject<Element | null>,
  onProgress?: (progress: number) => void,
): RefObject<number> {
  const progress = useRef(0);
  const report = useEffectEvent((value: number) => onProgress?.(value));

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    let frame = 0;
    let reported: number | undefined;
    const read = () => {
      frame = 0;
      const { top, height } = track.getBoundingClientRect();
      progress.current = trackProgress(top, height, window.innerHeight);
      if (progress.current !== reported) report((reported = progress.current));
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(read);
    };
    // The body changes size when content above the track loads, which moves the track.
    const resized =
      typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(schedule);
    resized?.observe(track);
    resized?.observe(document.body);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    read();
    return () => {
      cancelAnimationFrame(frame);
      resized?.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [trackRef]);

  return progress;
}
