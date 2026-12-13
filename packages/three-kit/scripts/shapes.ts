import { CylinderGeometry, Quaternion, Vector3, type BufferGeometry } from "three";

const UP = new Vector3(0, 1, 0);

export const at = <G extends BufferGeometry>(geometry: G, x: number, y: number, z: number): G => {
  geometry.translate(x, y, z);
  return geometry;
};

/** A thin cylinder from one point to another. */
export function rod(from: Vector3, to: Vector3, radius: number): BufferGeometry {
  const along = to.clone().sub(from);
  const geometry = new CylinderGeometry(radius, radius, along.length(), 12);
  geometry.applyQuaternion(new Quaternion().setFromUnitVectors(UP, along.normalize()));
  const middle = from.clone().add(to).multiplyScalar(0.5);
  return at(geometry, middle.x, middle.y, middle.z);
}
