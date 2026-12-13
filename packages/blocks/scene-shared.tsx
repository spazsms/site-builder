import { type DeviceTier } from "@site-builder/renderer";
import { lazy, useEffect, useState, type ComponentType, type RefObject } from "react";

/** Pieces the scroll-driven scene blocks share. */

/** Viewport heights of scrolling from one stop to the next. */
export const STEP = 1.2;
/**
 * How near a stop, in stops, its card shows while the camera moves. The two-sided window
 * (2 * NEAR * STEP) must be wider than a PageDown or Space press (about 0.875 of a viewport), or a
 * keyboard user steps over a card.
 */
export const NEAR = 0.45;

export interface CardText {
  label: string;
  eyebrow?: string | undefined;
  heading?: string | undefined;
  body?: string | undefined;
}

export function Card({ station }: { station: CardText }) {
  return (
    <>
      <p className="text-sm font-medium text-primary">{station.eyebrow ?? station.label}</p>
      <h2 className="mt-2 font-heading text-2xl font-semibold">
        {station.heading ?? station.label}
      </h2>
      {station.body && <p className="mt-3 text-muted-foreground">{station.body}</p>}
    </>
  );
}

/** Stands in for a scene when its code cannot be fetched. */
function LoadFailed({ onError }: { onError?: () => void }) {
  useEffect(() => onError?.(), [onError]);
  return <></>;
}

/** Loads a scene's code on demand. If the fetch fails, the block hears it through `onError`. */
export function lazyScene<P extends { onError?: () => void }>(
  load: () => Promise<ComponentType<P>>,
) {
  return lazy(() =>
    load().then(
      (component) => ({ default: component }),
      (error: unknown) => {
        console.warn("The 3D scene could not be loaded", error);
        return { default: LoadFailed as unknown as ComponentType<P> };
      },
    ),
  );
}

/** True once the section has come within a screen of view. */
export function useNear(track: RefObject<Element | null>): boolean {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        observer.disconnect();
        setNear(true);
      },
      { rootMargin: "100% 0px" },
    );
    observer.observe(track.current!);
    return () => observer.disconnect();
  }, [track]);
  return near;
}

export function pixelRatio(tier: DeviceTier): number | [number, number] {
  if (tier === "light") return 1;
  return [1, window.innerWidth < 768 ? 1.5 : 2];
}
