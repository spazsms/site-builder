import { PerspectiveCamera } from "three";
import { MODEL_SIZE } from "./normalize.ts";

export const ITEM_FOV = 35;
/** A model is a ball of this radius at most, so no turn of it is ever cut off. */
const RADIUS = MODEL_SIZE / 2;
/** How far above the model the camera looks from, in radians. */
const TILT = 0.2;

/** Places the camera of an object item, the same for the live scene and its still picture. */
export function frameItem(camera: PerspectiveCamera, aspect: number) {
  const half = (ITEM_FOV * Math.PI) / 360;
  // A box narrower than it is tall is bounded by its width instead.
  const narrowest = aspect < 1 ? Math.atan(Math.tan(half) * aspect) : half;
  const distance = (RADIUS * 0.95) / Math.sin(narrowest);
  camera.fov = ITEM_FOV;
  camera.aspect = aspect;
  camera.position.set(0, distance * Math.sin(TILT), distance * Math.cos(TILT));
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
}
