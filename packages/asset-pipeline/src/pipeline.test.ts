import { Document, NodeIO } from "@gltf-transform/core";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { optimiseImage, optimiseModel, PipelineError } from "./index.ts";

const DEMO = new URL("../../../apps/site/public/assets/kestrel.glb", import.meta.url);
const io = new NodeIO();

/** A gradient with noise: a flat colour would compress to nothing and prove little. */
async function texture(size: number): Promise<Uint8Array> {
  const raw = Buffer.alloc(size * size * 3);
  for (let i = 0; i < raw.length; i++) raw[i] = (i * 7 + ((i / 3) | 0) * 13) % 256;
  return new Uint8Array(
    await sharp(raw, { raw: { width: size, height: size, channels: 3 } })
      .png()
      .toBuffer(),
  );
}

async function glbWithTexture(size: number): Promise<Uint8Array> {
  const document = new Document();
  const buffer = document.createBuffer();
  const position = document
    .createAccessor()
    .setType("VEC3")
    .setArray(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]))
    .setBuffer(buffer);
  const uv = document
    .createAccessor()
    .setType("VEC2")
    .setArray(new Float32Array([0, 0, 1, 0, 0, 1]))
    .setBuffer(buffer);
  const map = document
    .createTexture("map")
    .setImage(await texture(size))
    .setMimeType("image/png");
  const material = document.createMaterial().setBaseColorTexture(map);
  const primitive = document
    .createPrimitive()
    .setAttribute("POSITION", position)
    .setAttribute("TEXCOORD_0", uv)
    .setMaterial(material);
  const mesh = document.createMesh().addPrimitive(primitive);
  document.createScene().addChild(document.createNode().setMesh(mesh));
  return io.writeBinary(document);
}

/** Glues a glTF JSON and its binary chunk back into a GLB (glTF Transform has no such call). */
function packGlb(json: object, bin?: Uint8Array): Uint8Array {
  const pad = (bytes: Uint8Array, fill: number) => {
    const out = new Uint8Array(Math.ceil(bytes.byteLength / 4) * 4).fill(fill);
    out.set(bytes);
    return out;
  };
  const chunks = [
    { type: 0x4e4f534a, data: pad(new TextEncoder().encode(JSON.stringify(json)), 0x20) },
    ...(bin ? [{ type: 0x004e4942, data: pad(bin, 0) }] : []),
  ];
  const length = 12 + chunks.reduce((sum, chunk) => sum + 8 + chunk.data.byteLength, 0);
  const glb = new Uint8Array(length);
  const view = new DataView(glb.buffer);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, length, true);
  let offset = 12;
  for (const chunk of chunks) {
    view.setUint32(offset, chunk.data.byteLength, true);
    view.setUint32(offset + 4, chunk.type, true);
    glb.set(chunk.data, offset + 8);
    offset += 8 + chunk.data.byteLength;
  }
  return glb;
}

describe("optimiseModel", () => {
  it("makes the demo model smaller and keeps it a valid, measured GLB", async () => {
    const original = new Uint8Array(await readFile(DEMO));
    const { bytes, stats } = await optimiseModel(original);
    expect(bytes.byteLength).toBeLessThan(original.byteLength);
    expect(stats).toMatchObject({ originalBytes: original.byteLength, bytes: bytes.byteLength });
    expect(stats.triangles).toBeGreaterThan(100);
    expect(stats.boundingBox.max[0]).toBeGreaterThan(stats.boundingBox.min[0]);
    const parsed = await io
      .registerExtensions((await import("@gltf-transform/extensions")).ALL_EXTENSIONS)
      .registerDependencies({ "meshopt.decoder": (await import("meshoptimizer")).MeshoptDecoder })
      .readBinary(bytes);
    expect(parsed.getRoot().listMeshes().length).toBeGreaterThan(0);
    expect(
      parsed
        .getRoot()
        .listExtensionsUsed()
        .map((e) => e.extensionName),
    ).toContain("EXT_meshopt_compression");
  });

  it("scales a 4096 px texture down to 2048 px WebP", async () => {
    const { bytes, stats } = await optimiseModel(await glbWithTexture(4096));
    expect(stats.largestTexture).toBe(2048);
    const parsed = await io
      .registerExtensions((await import("@gltf-transform/extensions")).ALL_EXTENSIONS)
      .readBinary(bytes);
    expect(parsed.getRoot().listTextures()[0]?.getMimeType()).toBe("image/webp");
  }, 60_000);

  it("refuses bytes that are not a GLB", async () => {
    await expect(optimiseModel(new Uint8Array([1, 2, 3, 4]))).rejects.toMatchObject({
      code: "invalid",
    });
  });

  it("refuses a GLB that points to an external file", async () => {
    const jsonDoc = await io.binaryToJSON(await glbWithTexture(16));
    jsonDoc.json.images = [{ uri: "https://evil.example/map.png" }];
    const error = await optimiseModel(packGlb(jsonDoc.json, jsonDoc.resources["@glb.bin"])).catch(
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(PipelineError);
    expect(error).toMatchObject({ code: "external-resource" });
  });
});

describe("optimiseImage", () => {
  const exif = { IFD0: { Copyright: "someone" } };

  it("strips EXIF from a JPEG", async () => {
    const jpeg = await sharp({ create: { width: 64, height: 64, channels: 3, background: "#369" } })
      .jpeg()
      .withExif(exif)
      .toBuffer();
    expect((await sharp(jpeg).metadata()).exif).toBeDefined();
    const result = await optimiseImage(jpeg);
    expect(result.mimeType).toBe("image/jpeg");
    expect((await sharp(result.bytes).metadata()).exif).toBeUndefined();
  });

  it("limits PNG and WebP to 2048 px and keeps the format", async () => {
    const png = await sharp({
      create: { width: 3000, height: 1000, channels: 3, background: "#fff" },
    })
      .png()
      .toBuffer();
    const small = await optimiseImage(png);
    expect(small.mimeType).toBe("image/png");
    expect(small.stats).toMatchObject({ width: 2048, height: 683 });

    const webp = await sharp({
      create: { width: 100, height: 100, channels: 3, background: "#000" },
    })
      .webp()
      .toBuffer();
    const kept = await optimiseImage(webp);
    expect(kept.mimeType).toBe("image/webp");
    expect(kept.stats.width).toBe(100);
  });

  it("refuses SVG and bytes that are not an image", async () => {
    await expect(
      optimiseImage(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'/>")),
    ).rejects.toBeInstanceOf(PipelineError);
    await expect(optimiseImage(new Uint8Array([0, 1, 2]))).rejects.toMatchObject({
      code: "invalid",
    });
  });
});
