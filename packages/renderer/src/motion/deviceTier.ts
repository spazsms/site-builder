import { createContext, useContext, useSyncExternalStore } from "react";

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

/** The visitor's device tier, detected once. `static` while prerendering: the poster comes first. */
export function useDeviceTier(): DeviceTier {
  const noWebgl = useContext(NoWebglContext);
  return useSyncExternalStore<DeviceTier>(
    never,
    // Skips the probe when the studio forces the fallback.
    () => (noWebgl ? "static" : (detected ??= deviceTier(readSignals()))),
    () => "static",
  );
}
