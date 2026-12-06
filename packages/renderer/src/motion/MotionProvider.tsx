import type { Theme } from "@site-builder/schema";
import { createContext, useContext, type ReactNode } from "react";
import { useMediaQuery } from "./useMediaQuery";
import { useSmoothScroll } from "./useSmoothScroll";

export type MotionLevel = Theme["motion"];

// Still unless a provider says otherwise, so nothing animates by accident.
const MotionContext = createContext<MotionLevel>("off");

/**
 * Applies the site's motion level, which the visitor's reduced-motion setting overrides.
 * Smooth scrolling runs only at the `full` level.
 */
export function MotionProvider({
  level,
  forceReduced = false,
  children,
}: {
  level: MotionLevel;
  /** Treats the visitor as asking for reduced motion: the studio preview checks the fallbacks. */
  forceReduced?: boolean;
  children: ReactNode;
}) {
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)");
  const effective = reduced || forceReduced ? "off" : level;
  useSmoothScroll(effective === "full");
  return <MotionContext value={effective}>{children}</MotionContext>;
}

/** `off` means no animation: scroll scenes cut between keyframes (`keyframes` with `snap`). */
export const useMotionLevel = () => useContext(MotionContext);
