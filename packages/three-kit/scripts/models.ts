import { buildDrone } from "./drone.ts";
import { buildHalo } from "./halo.ts";
import { buildSpeaker } from "./speaker.ts";
import { buildSwift } from "./swift.ts";

/** Every code-built model: the file name it ships under in apps/site/public/assets, and its builder. */
export const MODELS = {
  drone: { file: "kestrel.glb", build: buildDrone },
  swift: { file: "swift.glb", build: buildSwift },
  halo: { file: "halo.glb", build: buildHalo },
  speaker: { file: "speaker.glb", build: buildSpeaker },
} as const;

export type ModelName = keyof typeof MODELS;
