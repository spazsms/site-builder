import { Box3, Color, Mesh, Vector3, type BufferGeometry, type Object3D } from "three";
import type { MeshStandardMaterial } from "three";

/** The space kept between two parts that are fully apart, as a share of their size. */
const GAP = 1.05;

/** The first level of a model that has more than one thing in it: its parts. */
function partsOf(model: Object3D): Object3D[] {
  let node = model;
  while (node.children.length === 1 && !(node instanceof Mesh)) node = node.children[0]!;
  return node instanceof Mesh ? [node] : node.children;
}

/** A spread of directions, so parts that share a middle still go different ways. */
function direction(index: number): Vector3 {
  const angle = index * 2.39996; // the golden angle
  return new Vector3(Math.cos(angle), ((index % 3) - 1) * 0.5, Math.sin(angle)).normalize();
}

/**
 * Takes a model apart: each part moves away from the middle, far enough at 1 that no two overlap.
 * `at` places the parts for 0 to 1 and returns how much to shrink the drawing so that all of them
 * stay in the picture.
 */
export function explodable(model: Object3D): { count: number; at: (amount: number) => number } {
  model.updateMatrixWorld(true);
  const parts = partsOf(model).map((part) => {
    const inParent = part.parent!.matrixWorld.clone().invert();
    const box = new Box3().setFromObject(part).applyMatrix4(inParent);
    return { part, box, rest: part.position.clone() };
  });
  const solid = parts.filter(({ box }) => !box.isEmpty());
  const whole = solid.reduce((all, { box }) => all.union(box), new Box3());
  const middle = whole.getCenter(new Vector3());
  const size = whole.getSize(new Vector3()).length();
  const near = size * 0.01;

  const placed = solid.map(({ part, box, rest }) => {
    const centre = box.getCenter(new Vector3());
    return { part, rest, centre, half: box.getSize(new Vector3()).multiplyScalar(0.5) };
  });
  const ways: Vector3[] = [];
  placed.forEach(({ centre }, index) => {
    const way = centre.clone().sub(middle);
    let turn = index;
    while (solid.length > 1 && [new Vector3(), ...ways].some((w) => w.distanceTo(way) < near)) {
      way.addScaledVector(direction(turn++), size / 4);
    }
    ways.push(way);
  });

  // The least spread at which every pair is clear along at least one axis.
  let spread = 0;
  for (let i = 0; i < placed.length; i++) {
    for (let j = i + 1; j < placed.length; j++) {
      const clear = (["x", "y", "z"] as const).map((axis) => {
        const gap = placed[i]!.centre[axis] - placed[j]!.centre[axis];
        const way = ways[i]![axis] - ways[j]![axis];
        const room = (placed[i]!.half[axis] + placed[j]!.half[axis]) * GAP;
        if (Math.abs(way) < 1e-9) return Math.abs(gap) >= room ? 0 : Infinity;
        return Math.max(0, (Math.sign(way) * room - gap) / way);
      });
      const least = Math.min(...clear);
      if (Number.isFinite(least)) spread = Math.max(spread, least);
    }
  }

  const reach = Math.max(
    size / 2,
    ...placed.map(
      ({ centre, half }, index) =>
        centre.clone().addScaledVector(ways[index]!, spread).sub(middle).length() + half.length(),
    ),
  );
  const shrink = placed.length > 1 && reach > 0 ? size / 2 / reach : 1;

  return {
    count: solid.length,
    at(amount) {
      if (placed.length < 2) return 1;
      placed.forEach(({ part, rest }, index) => {
        part.position.copy(rest).addScaledVector(ways[index]!, spread * amount);
      });
      return 1 + (shrink - 1) * amount;
    },
  };
}

/**
 * Colours a model: the materials whose name says `tint`, or else the one that covers the most
 * triangles. `null` gives them their own colour back.
 */
export function tintable(model: Object3D): (hex: string | null) => void {
  const cover = new Map<MeshStandardMaterial, number>();
  model.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const geometry = object.geometry as BufferGeometry;
    const count = (geometry.index ?? geometry.getAttribute("position")).count / 3;
    for (const material of [object.material as MeshStandardMaterial].flat()) {
      if (material.color instanceof Color) {
        cover.set(material, (cover.get(material) ?? 0) + count);
      }
    }
  });
  const named = [...cover.keys()].filter((material) => /tint/i.test(material.name));
  const most = [...cover].sort((a, b) => b[1] - a[1])[0]?.[0];
  const targets = (named.length > 0 ? named : most ? [most] : []).map((material) => ({
    material,
    own: material.color.clone(),
  }));
  return (hex) => {
    for (const { material, own } of targets) {
      if (hex) material.color.set(hex);
      else material.color.copy(own);
    }
  };
}
