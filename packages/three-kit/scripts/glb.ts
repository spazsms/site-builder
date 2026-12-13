import { Document, NodeIO } from "@gltf-transform/core";
import { Color, type BufferGeometry } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export type Part = {
  name: string;
  color: string;
  metal: number;
  rough: number;
  shapes: BufferGeometry[];
};

/** A binary glTF with one named mesh per part and one flat material each (no textures). */
export async function buildGlb(sceneName: string, parts: Part[]): Promise<Uint8Array> {
  const document = new Document();
  const buffer = document.createBuffer();
  const scene = document.createScene(sceneName);
  const accessor = (
    type: "VEC3" | "SCALAR",
    array: Float32Array<ArrayBuffer> | Uint16Array<ArrayBuffer>,
  ) => document.createAccessor().setType(type).setArray(array).setBuffer(buffer);

  for (const { name, color, metal, rough, shapes } of parts) {
    const geometry = mergeGeometries(shapes);
    const { r, g, b } = new Color(color);
    const material = document
      .createMaterial(name)
      .setBaseColorFactor([r, g, b, 1])
      .setMetallicFactor(metal)
      .setRoughnessFactor(rough);
    const primitive = document
      .createPrimitive()
      .setAttribute(
        "POSITION",
        accessor("VEC3", new Float32Array(geometry.getAttribute("position").array)),
      )
      .setAttribute(
        "NORMAL",
        accessor("VEC3", new Float32Array(geometry.getAttribute("normal").array)),
      )
      .setIndices(accessor("SCALAR", new Uint16Array(geometry.getIndex()!.array)))
      .setMaterial(material);
    scene.addChild(
      document.createNode(name).setMesh(document.createMesh(name).addPrimitive(primitive)),
    );
  }
  return new NodeIO().writeBinary(document);
}
