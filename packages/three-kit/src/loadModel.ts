import type { Group } from "three";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { normalizeModel } from "./normalize.ts";

// The asset pipeline writes meshopt geometry and WebP textures. The browser decodes WebP itself;
// meshopt needs its (small, WebAssembly) decoder.
// shortcut: no Draco or KTX2 decoders, the pipeline never writes them. Add them if a backend's
// own pipeline does.
const loader = () => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

/** Loads a .glb or .gltf and normalises it. Rejects if the file cannot be fetched or read. */
export async function loadModel(url: string): Promise<Group> {
  return normalizeModel((await loader().loadAsync(url)).scene);
}

/** As `loadModel`, for a self-contained .glb already in memory. */
export async function parseModel(data: ArrayBuffer): Promise<Group> {
  return normalizeModel((await loader().parseAsync(data, "")).scene);
}
