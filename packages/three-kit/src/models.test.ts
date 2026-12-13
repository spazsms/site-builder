import { readFile } from "node:fs/promises";
import { NodeIO } from "@gltf-transform/core";
import { optimiseModel } from "@site-builder/asset-pipeline";
import { Mesh, Box3, Vector3, type Object3D } from "three";
import { describe, expect, it } from "vitest";
import { MODELS, type ModelName } from "../scripts/models.ts";
import { MODEL_SIZE, parseModel } from "./index.ts";

const ASSETS = new URL("../../../apps/site/public/assets/", import.meta.url);
const MAX_BYTES = 1024 * 1024;
const MAX_TEXTURE = 2048;

const PARTS: Record<ModelName, string[]> = {
  drone: ["body", "arms", "rotors", "gimbal", "battery"],
  lantern: ["envelope", "trim", "ropes", "basket", "burner", "lamp"],
  halo: ["band", "pad", "yokes", "cups", "cushions", "accents"],
};

const centre = (object: Object3D) => new Box3().setFromObject(object).getCenter(new Vector3());

describe.each(Object.keys(MODELS) as ModelName[])("code-built model %s", (name) => {
  const { file, build } = MODELS[name];

  it("parses, is under 1 MB and carries no texture over 2048 px", async () => {
    const built = await build();
    const document = await new NodeIO().readBinary(built);
    for (const texture of document.getRoot().listTextures()) {
      const [w = 0, h = 0] = texture.getSize() ?? [0, 0];
      expect(Math.max(w, h)).toBeLessThanOrEqual(MAX_TEXTURE);
    }
    const { bytes } = await optimiseModel(new Uint8Array(built));
    expect(bytes.byteLength).toBeLessThan(MAX_BYTES);

    // Meshopt geometry: loads only with the decoder.
    const model = await parseModel(bytes.slice().buffer);
    model.updateMatrixWorld(true);
    for (const part of PARTS[name]) expect(model.getObjectByName(part), part).toBeInstanceOf(Mesh);
    expect(new Box3().setFromObject(model).getSize(new Vector3()).length()).toBeCloseTo(MODEL_SIZE);
    expect(centre(model).length()).toBeCloseTo(0);
  });

  it("is the file the site ships (rebuild with npm run build:<name> -w packages/three-kit)", async () => {
    const { bytes } = await optimiseModel(new Uint8Array(await build()));
    const shipped = new Uint8Array(await readFile(new URL(file, ASSETS)));
    expect(shipped.byteLength).toBeLessThan(MAX_BYTES);
    expect(Buffer.from(shipped).equals(Buffer.from(bytes))).toBe(true);
  });
});

describe("lantern", () => {
  it("has an envelope whose faces point outwards, and its lamp at the front", async () => {
    const document = await new NodeIO().readBinary(await MODELS.lantern.build());
    const mesh = document
      .getRoot()
      .listMeshes()
      .find((m) => m.getName() === "envelope")!;
    const primitive = mesh.listPrimitives()[0]!;
    const position = primitive.getAttribute("POSITION")!;
    const normal = primitive.getAttribute("NORMAL")!;
    let outward = 0;
    let wide = 0;
    for (let i = 0; i < position.getCount(); i++) {
      const [x = 0, , z = 0] = position.getElement(i, []);
      const [nx = 0, , nz = 0] = normal.getElement(i, []);
      if (Math.hypot(x, z) < 0.2) continue;
      wide++;
      if (x * nx + z * nz > 0) outward++;
    }
    expect(wide).toBeGreaterThan(100);
    expect(outward).toBe(wide);

    const model = await parseModel(
      (await optimiseModel(await MODELS.lantern.build())).bytes.slice().buffer,
    );
    model.updateMatrixWorld(true);
    expect(centre(model.getObjectByName("lamp")!).z).toBeGreaterThan(0);
  });
});

describe("halo", () => {
  it("has two cups, one each side, below the band", async () => {
    const model = await parseModel(
      (await optimiseModel(await MODELS.halo.build())).bytes.slice().buffer,
    );
    model.updateMatrixWorld(true);
    const cups = new Box3().setFromObject(model.getObjectByName("cups")!);
    expect(cups.min.x).toBeLessThan(-0.3 * MODEL_SIZE * 0.5);
    expect(cups.max.x).toBeGreaterThan(0.3 * MODEL_SIZE * 0.5);
    expect(centre(model.getObjectByName("cups")!).y).toBeLessThan(
      centre(model.getObjectByName("band")!).y,
    );
  });
});
