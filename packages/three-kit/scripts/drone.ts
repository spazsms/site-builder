import { Document, NodeIO } from "@gltf-transform/core";
import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type BufferGeometry,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// A placeholder drone from simple shapes. Y is up and the front faces +Z. It is drawn close to
// the normalised size, so the demo's camera targets read directly as model coordinates.

const UP = new Vector3(0, 1, 0);
const CORNERS = [
  [1, 1],
  [-1, 1],
  [-1, -1],
  [1, -1],
] as const;
const motorAt = (x: number, z: number) => new Vector3(x * 0.95, 0.15, z * 0.85);

const at = <G extends BufferGeometry>(geometry: G, x: number, y: number, z: number): G => {
  geometry.translate(x, y, z);
  return geometry;
};

function rod(from: Vector3, to: Vector3, radius: number): BufferGeometry {
  const along = to.clone().sub(from);
  const geometry = new CylinderGeometry(radius, radius, along.length(), 12);
  geometry.applyQuaternion(new Quaternion().setFromUnitVectors(UP, along.normalize()));
  const middle = from.clone().add(to).multiplyScalar(0.5);
  return at(geometry, middle.x, middle.y, middle.z);
}

function parts() {
  const body = new SphereGeometry(0.5, 40, 24).scale(0.9, 0.42, 1.2);
  const arms = CORNERS.flatMap(([x, z]) => {
    const motor = motorAt(x, z);
    return [
      rod(new Vector3(x * 0.25, 0.05, z * 0.3), motor, 0.055),
      at(new CylinderGeometry(0.11, 0.11, 0.2, 20), motor.x, motor.y, motor.z),
    ];
  });
  const rotors = CORNERS.flatMap(([x, z]) => {
    const { x: mx, z: mz } = motorAt(x, z);
    return [
      at(new TorusGeometry(0.46, 0.025, 10, 48).rotateX(Math.PI / 2), mx, 0.3, mz),
      at(new BoxGeometry(0.8, 0.015, 0.07).rotateY((x * z * Math.PI) / 5), mx, 0.29, mz),
      at(new CylinderGeometry(0.045, 0.045, 0.07, 12), mx, 0.29, mz),
      // Two spokes carry the guard.
      at(new BoxGeometry(0.02, 0.02, 0.92).rotateY((x * z * -Math.PI) / 4), mx, 0.24, mz),
    ];
  });
  const gimbal = [
    at(new BoxGeometry(0.07, 0.16, 0.07), 0, -0.15, 0.42),
    at(new SphereGeometry(0.15, 28, 18), 0, -0.24, 0.42),
    at(new CylinderGeometry(0.075, 0.075, 0.12, 24).rotateX(Math.PI / 2), 0, -0.24, 0.57),
  ];
  const battery = [
    at(new BoxGeometry(0.46, 0.2, 0.34), 0, 0.13, -0.58),
    at(new BoxGeometry(0.2, 0.03, 0.04), 0, 0.2, -0.76),
  ];
  return [
    { name: "body", color: "#d9d6cf", metal: 0.2, rough: 0.45, shapes: [body] },
    { name: "arms", color: "#4a4e54", metal: 0.6, rough: 0.4, shapes: arms },
    { name: "rotors", color: "#ff4a3d", metal: 0.1, rough: 0.5, shapes: rotors },
    { name: "gimbal", color: "#80858c", metal: 0.8, rough: 0.25, shapes: gimbal },
    { name: "battery", color: "#2e3136", metal: 0.3, rough: 0.6, shapes: battery },
  ];
}

/** The drone as a binary glTF, with one named mesh per part. */
export async function buildDrone(): Promise<Uint8Array> {
  const document = new Document();
  const buffer = document.createBuffer();
  const scene = document.createScene("kestrel");
  const accessor = (
    type: "VEC3" | "SCALAR",
    array: Float32Array<ArrayBuffer> | Uint16Array<ArrayBuffer>,
  ) => document.createAccessor().setType(type).setArray(array).setBuffer(buffer);

  for (const { name, color, metal, rough, shapes } of parts()) {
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
