import { createContext, useContext, useEffect, useState, useSyncExternalStore } from "react";

/** `full` 3D, a `light` 3D scene, or a `static` poster. */
export type DeviceTier = "full" | "light" | "static";

export interface DeviceSignals {
  webgl: boolean;
  saveData?: boolean;
  /** Gigabytes, where the browser reports it. */
  memory?: number;
  cores?: number;
}

// shortcut: thresholds not measured on real phones; tune them at the phase gate (step 17).
export function deviceTier({ webgl, saveData, memory, cores }: DeviceSignals): DeviceTier {
  if (!webgl || saveData) return "static";
  if ((memory !== undefined && memory <= 4) || (cores !== undefined && cores <= 4)) return "light";
  return "full";
}

function readSignals(): DeviceSignals {
  const gl = document.createElement("canvas").getContext("webgl2");
  // Browsers cap live contexts, so give the probe's one back.
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  const device = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean };
  };
  return {
    webgl: Boolean(gl),
    saveData: device.connection?.saveData,
    memory: device.deviceMemory,
    cores: device.hardwareConcurrency,
  };
}

let detected: DeviceTier | undefined;
const never = () => () => {};

/** The studio preview sets this to show the no-WebGL fallbacks on a machine that has WebGL. */
export const NoWebglContext = createContext(false);

/**
 * How far from the screen a scene's section may be before its device is probed: one screen height.
 * The first WebGL context waits on the GPU process, a 40 to 330 ms stall on the main thread (on
 * Chrome even when a worker asks), so it is not made while the page loads for a scene nobody is near.
 */
const NEAR = "100% 0px";

/**
 * The tier of the visitor's device, probed once. It is `static` (the poster) while prerendering,
 * while hydrating and until the section `sectionId` comes near the screen, so a scene far down the
 * page costs nothing at load and a device with no WebGL never swaps layouts. Pass `margin` when the
 * 3D starts closer to the screen than that: there is no reason to probe earlier than it runs.
 */
export function useDeviceTier(sectionId: string, margin = NEAR): DeviceTier {
  const noWebgl = useContext(NoWebglContext);
  const [reached, setReached] = useState(false);
  // A browser with no IntersectionObserver cannot tell, so it probes at once, as before.
  const near = reached || typeof IntersectionObserver === "undefined";
  useEffect(() => {
    const section = document.getElementById(sectionId);
    if (noWebgl || near || !section) return;
    const observer = new IntersectionObserver(
      ([entry]) => entry?.isIntersecting && setReached(true),
      { rootMargin: margin },
    );
    observer.observe(section);
    return () => observer.disconnect();
  }, [sectionId, margin, noWebgl, near]);
  return useSyncExternalStore<DeviceTier>(
    never,
    // Skips the probe when the studio forces the fallback, and until the section is near.
    () => (noWebgl || !near ? "static" : (detected ??= deviceTier(readSignals()))),
    () => "static",
  );
}
