import { Document, ImageUtils, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTMeshoptCompression } from "@gltf-transform/extensions";
import { dedup, getBounds, meshopt, prune, textureCompress, weld } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";
import sharp from "sharp";
import { PipelineError } from "./errors.ts";

export const MAX_TEXTURE_SIZE = 2048;

export interface ModelStats {
  originalBytes: number;
  bytes: number;
  /** Axis-aligned box of the scene in model units, measured before compression. */
  boundingBox: { min: [number, number, number]; max: [number, number, number] };
  triangles: number;
  /** Longest side, in pixels, of the largest texture in the result. 0 when there are none. */
  largestTexture: number;
}

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  "meshopt.decoder": MeshoptDecoder,
  "meshopt.encoder": MeshoptEncoder,
});

function countTriangles(document: Document): number {
  let triangles = 0;
  for (const mesh of document.getRoot().listMeshes()) {
    for (const primitive of mesh.listPrimitives()) {
      const count = (primitive.getIndices() ?? primitive.getAttribute("POSITION"))?.getCount() ?? 0;
      const mode = primitive.getMode();
      if (mode === 4) triangles += Math.floor(count / 3);
      else if (mode === 5 || mode === 6) triangles += Math.max(count - 2, 0);
    }
  }
  return triangles;
}

function largestTexture(document: Document): number {
  let largest = 0;
  for (const texture of document.getRoot().listTextures()) {
    const image = texture.getImage();
    const mimeType = texture.getMimeType();
    if (!image || !mimeType) continue;
    largest = Math.max(largest, ...(ImageUtils.getSize(image, mimeType) ?? [0]));
  }
  return largest;
}

/**
 * Compresses a self-contained GLB for the web: dedup, prune, weld, meshopt geometry and WebP
 * textures of at most 2048 px. Refuses a file that does not parse or reads files outside itself.
 */
export async function optimiseModel(
  bytes: Uint8Array,
): Promise<{ bytes: Uint8Array; stats: ModelStats }> {
  let document: Document;
  try {
    // binaryToJSON throws on any buffer or image URI that is not a data: URI.
    await io.binaryToJSON(bytes);
    document = await io.readBinary(bytes);
  } catch (error) {
    if (error instanceof Error && /external/.test(error.message)) {
      throw new PipelineError("external-resource", "The model points to files outside the GLB.");
    }
    throw new PipelineError("invalid", "The file is not a valid GLB model.");
  }

  const scene = document.getRoot().getDefaultScene() ?? document.getRoot().listScenes()[0];
  if (!scene || document.getRoot().listMeshes().length === 0) {
    throw new PipelineError("invalid", "The model has no mesh to show.");
  }
  const { min, max } = getBounds(scene);
  const triangles = countTriangles(document);

  await MeshoptEncoder.ready;
  await MeshoptDecoder.ready;
  document.createExtension(EXTMeshoptCompression).setRequired(true);
  await document.transform(
    // Names are kept: a material called "tint" is what the colour swatches paint.
    dedup({ keepUniqueNames: true }),
    prune(),
    weld(),
    textureCompress({
      encoder: sharp,
      targetFormat: "webp",
      resize: [MAX_TEXTURE_SIZE, MAX_TEXTURE_SIZE],
    }),
    meshopt({ encoder: MeshoptEncoder, level: "high" }),
  );

  const result = await io.writeBinary(document);
  return {
    bytes: result,
    stats: {
      originalBytes: bytes.byteLength,
      bytes: result.byteLength,
      boundingBox: { min: [min[0], min[1], min[2]], max: [max[0], max[1], max[2]] },
      triangles,
      largestTexture: largestTexture(document),
    },
  };
}
