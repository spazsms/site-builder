import { optimiseImage } from "./image.ts";
import { optimiseModel } from "./model.ts";

/**
 * The library as an upload optimiser, for a backend that runs it in the same process (the dev
 * middleware, tests). Matches `OptimiseFile` of `@site-builder/sdk`.
 */
export async function optimiseFile(file: {
  kind: "model" | "image";
  bytes: Uint8Array;
}): Promise<{ bytes: Uint8Array; contentType: string }> {
  if (file.kind === "model") {
    return { bytes: (await optimiseModel(file.bytes)).bytes, contentType: "model/gltf-binary" };
  }
  const { bytes, mimeType } = await optimiseImage(file.bytes);
  return { bytes, contentType: mimeType };
}
