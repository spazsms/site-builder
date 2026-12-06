import { Box3, Group, Vector3, type Object3D } from "three";

/** The diagonal every model is scaled to, so camera distances mean the same for all of them. */
export const MODEL_SIZE = 4;

/**
 * Wraps a model in a group that holds it centred on the origin at a standard size. Animate the
 * returned group, or a parent of it, so poses never fight the normalisation.
 */
export function normalizeModel(model: Object3D, size = MODEL_SIZE): Group {
  const box = new Box3().setFromObject(model);
  const wrapper = new Group();
  wrapper.add(model);
  if (box.isEmpty()) return wrapper;
  const diagonal = box.getSize(new Vector3()).length();
  const scale = diagonal > 0 ? size / diagonal : 1;
  wrapper.scale.setScalar(scale);
  wrapper.position.copy(box.getCenter(new Vector3())).multiplyScalar(-scale);
  return wrapper;
}
