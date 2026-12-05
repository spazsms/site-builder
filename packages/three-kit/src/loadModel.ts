import type { Group } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { normalizeModel } from "./normalize.ts";

// shortcut: no Draco, Meshopt or KTX2 decoders. Add them when the Phase 2 asset pipeline
// starts compressing uploads.

/** Loads a .glb or .gltf and normalises it. Rejects if the file cannot be fetched or read. */
export async function loadModel(url: string): Promise<Group> {
  return normalizeModel((await new GLTFLoader().loadAsync(url)).scene);
}

/** As `loadModel`, for a self-contained .glb already in memory. */
export async function parseModel(data: ArrayBuffer): Promise<Group> {
  return normalizeModel((await new GLTFLoader().parseAsync(data, "")).scene);
}
