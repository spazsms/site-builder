import { readFile } from "node:fs/promises";
import { optimiseModel } from "@site-builder/asset-pipeline";
import { Box3, BoxGeometry, Mesh, Object3D, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import demo from "../../../templates/demo.json";
import { buildDrone } from "../scripts/drone.ts";
import { MODEL_SIZE, normalizeModel, parseModel } from "./index.ts";

const SHIPPED = new URL("../../../apps/site/public/assets/kestrel.glb", import.meta.url);

const measure = (object: Object3D) => {
  const box = new Box3().setFromObject(object);
  return { size: box.getSize(new Vector3()), center: box.getCenter(new Vector3()) };
};

describe("placeholder drone", () => {
  it("is a small .glb with named parts, front to +Z", async () => {
    const built = await buildDrone();
    const { bytes } = await optimiseModel(new Uint8Array(built));
    expect(bytes.byteLength).toBeLessThan(5 * 1024 * 1024);
    // The demo records both sizes and ships the optimised copy, so rebuilding the model must
    // update them (npm run build:drone -w packages/three-kit).
    expect(demo.assets.ast_kestrel).toMatchObject({
      bytes: bytes.byteLength,
      originalBytes: built.byteLength,
    });
    expect((await readFile(SHIPPED)).byteLength).toBe(bytes.byteLength);

    // Meshopt geometry: loads only with the decoder.
    const model = await parseModel(bytes.slice().buffer);
    model.updateMatrixWorld(true);
    for (const name of ["body", "arms", "rotors", "gimbal", "battery"]) {
      expect(model.getObjectByName(name), name).toBeInstanceOf(Mesh);
    }
    expect(measure(model.getObjectByName("gimbal")!).center.z).toBeGreaterThan(0);
    expect(measure(model.getObjectByName("battery")!).center.z).toBeLessThan(0);
    expect(measure(model).size.length()).toBeCloseTo(MODEL_SIZE);
    expect(measure(model).center.length()).toBeCloseTo(0);
  });
});

describe("normalizeModel", () => {
  it("centres and scales a model that is offset and already transformed", () => {
    const mesh = new Mesh(new BoxGeometry(10, 20, 20));
    mesh.position.set(100, -40, 7);
    mesh.scale.setScalar(3);
    const { size, center } = measure(normalizeModel(mesh));
    expect(size.length()).toBeCloseTo(MODEL_SIZE);
    expect(center.length()).toBeCloseTo(0);
  });

  it("leaves an empty model alone rather than scaling by infinity", () => {
    expect(normalizeModel(new Object3D()).scale.toArray()).toEqual([1, 1, 1]);
  });
});
