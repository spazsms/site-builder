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
  swift: ["fuselage", "wings", "tail", "canopy", "engine", "cargo", "trim"],
  halo: ["band", "pad", "yokes", "cups", "cushions", "accents"],
  speaker: ["tint", "back", "grille", "driver", "loop"],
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

describe("swift", () => {
  it("is a flat glider: wider than tall, nose and canopy toward +Z, cargo underneath", async () => {
    const model = await parseModel(
      (await optimiseModel(await MODELS.swift.build())).bytes.slice().buffer,
    );
    model.updateMatrixWorld(true);
    const size = new Box3().setFromObject(model).getSize(new Vector3());
    // Flat is the point: the journey scene's floor sits just under the route.
    expect(size.x).toBeGreaterThan(size.y * 2);
    expect(centre(model.getObjectByName("canopy")!).z).toBeGreaterThan(0);
    expect(centre(model.getObjectByName("engine")!).z).toBeLessThan(0);
    expect(centre(model.getObjectByName("cargo")!).y).toBeLessThan(
      centre(model.getObjectByName("fuselage")!).y,
    );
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
