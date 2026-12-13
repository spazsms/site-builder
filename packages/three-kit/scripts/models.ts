import { buildDrone } from "./drone.ts";
import { buildHalo } from "./halo.ts";
import { buildLantern } from "./lantern.ts";

/** Every code-built model: the file name it ships under in apps/site/public/assets, and its builder. */
export const MODELS = {
  drone: { file: "kestrel.glb", build: buildDrone },
  lantern: { file: "lantern.glb", build: buildLantern },
  halo: { file: "halo.glb", build: buildHalo },
} as const;

export type ModelName = keyof typeof MODELS;
