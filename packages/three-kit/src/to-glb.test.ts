import { optimiseModel } from "@site-builder/asset-pipeline";
import { Box3, BoxGeometry, Mesh, MeshStandardMaterial, Scene, Vector3 } from "three";
import { USDZExporter } from "three/addons/exporters/USDZExporter.js";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { parseModel } from "./loadModel.ts";
import { toGlb } from "./to-glb.ts";

// The browser has these; Node does not. GLTFExporter reads blobs, FileLoader reports progress.
beforeAll(() => {
  globalThis.ProgressEvent ??= class extends Event {} as unknown as typeof ProgressEvent;
  globalThis.FileReader ??= class {
    result: ArrayBuffer | null = null;
    onloadend: (() => void) | null = null;
    readAsArrayBuffer(blob: Blob) {
      void blob.arrayBuffer().then((buffer) => {
        this.result = buffer;
        this.onloadend?.();
      });
    }
  } as unknown as typeof FileReader;
});
afterEach(() => vi.restoreAllMocks());

// One triangle, 2 wide and 1 tall, red.
const points = new Float32Array([0, 0, 0, 2, 0, 0, 0, 1, 0]);
const bin = new File([points], "tri.bin");
const gltf = (uri: string) =>
  new File(
    [
      JSON.stringify({
        asset: { version: "2.0" },
        scene: 0,
        scenes: [{ nodes: [0] }],
        nodes: [{ mesh: 0 }],
        meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }],
        materials: [{ pbrMetallicRoughness: { baseColorFactor: [1, 0, 0, 1] } }],
        accessors: [
          {
            bufferView: 0,
            componentType: 5126,
            count: 3,
            type: "VEC3",
            min: [0, 0, 0],
            max: [2, 1, 0],
          },
        ],
        bufferViews: [{ buffer: 0, byteLength: 36 }],
        buffers: [{ uri, byteLength: 36 }],
      }),
    ],
    "tri.gltf",
  );
const obj = new File(
  ["mtllib tri.mtl\nv 0 0 0\nv 2 0 0\nv 0 1 0\nusemtl red\nf 1 2 3\n"],
  "tri.obj",
);
const mtl = new File(["newmtl red\nKd 1 0 0\n"], "tri.mtl");

async function usdz() {
  const scene = new Scene();
  scene.add(new Mesh(new BoxGeometry(2, 1, 1), new MeshStandardMaterial({ color: 0xff0000 })));
  return new File([await new USDZExporter().parseAsync(scene)], "box.usdz");
}

/** The bounds (before the pipeline) and colour of what a converted file holds. */
async function read(file: File) {
  const data = await file.arrayBuffer();
  const optimised = await optimiseModel(new Uint8Array(data.slice(0)));
  expect(optimised).toBeTruthy();
  const model = await parseModel(data);
  let color = "";
  model.traverse((object) => {
    if (object instanceof Mesh)
      color = (object.material as MeshStandardMaterial).color.getHexString();
  });
  // The bounds of the file itself: inside the wrapper that normalises it.
  const inner = model.children[0]!;
  model.remove(inner);
  const size = new Box3().setFromObject(inner).getSize(new Vector3());
  return { size: size.toArray().map((n) => Math.round(n * 100) / 100), color };
}

describe("toGlb", () => {
  it("turns a .gltf with its .bin into one GLB", async () => {
    const glb = await toGlb([gltf("tri.bin"), bin]);
    expect(glb.name).toBe("tri.glb");
    expect(glb.type).toBe("model/gltf-binary");
    expect(await read(glb)).toEqual({ size: [2, 1, 0], color: "ff0000" });
  });

  it("turns an .obj with its .mtl into one GLB", async () => {
    expect(await read(await toGlb([obj, mtl]))).toEqual({ size: [2, 1, 0], color: "ff0000" });
  });

  it("turns a .usdz into one GLB", async () => {
    expect(await read(await toGlb([await usdz()]))).toEqual({ size: [2, 1, 1], color: "ff0000" });
  });

  it("names the file that is missing", async () => {
    await expect(toGlb([gltf("tri.bin")])).rejects.toThrow("tri.bin is missing");
    await expect(toGlb([obj])).rejects.toThrow("tri.mtl is missing");
  });

  it("never fetches an address inside a model", async () => {
    const fetched = vi.spyOn(globalThis, "fetch");
    await expect(toGlb([gltf("https://example.com/x.bin"), bin])).rejects.toThrow("web address");
    await expect(toGlb([new File(["mtllib //example.com/x.mtl\n"], "a.obj")])).rejects.toThrow(
      "web address",
    );
    expect(fetched).not.toHaveBeenCalled();
  });

  it("refuses more than 50 MB before reading any of it", async () => {
    const big = new File([new Uint8Array(1)], "tri.bin");
    Object.defineProperty(big, "size", { value: 50_000_001 });
    const main = gltf("tri.bin");
    const text = vi.spyOn(main, "text");
    await expect(toGlb([main, big])).rejects.toThrow("over 50 MB");
    expect(text).not.toHaveBeenCalled();
  });

  it("reads a line full of spaces quickly", async () => {
    const line = `mtllib a${" ".repeat(50_000)}b\n`;
    const started = performance.now();
    await expect(toGlb([new File([line], "a.obj")])).rejects.toThrow("is missing");
    expect(performance.now() - started).toBeLessThan(500);
  });

  it("takes one model at a time", async () => {
    await expect(toGlb([obj, gltf("tri.bin")])).rejects.toThrow("one model");
  });
});
