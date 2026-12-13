import { CylinderGeometry, TorusGeometry, Vector3 } from "three";
import { buildGlb, type Part } from "./glb.ts";
import { at, rod } from "./shapes.ts";

// Over-ear headphones for the reveal template: wide and flat, so they cover big type. Y is up
// and the band sits in the XY plane, facing +Z.

const SIDES = [1, -1] as const;

function parts(): Part[] {
  const band = [new TorusGeometry(0.62, 0.04, 14, 56, Math.PI)];
  const pad = [new TorusGeometry(0.58, 0.06, 12, 32, 1.1).rotateZ(Math.PI / 2 - 0.55)];
  const yokes = SIDES.map((s) =>
    rod(new Vector3(s * 0.62, 0.04, 0), new Vector3(s * 0.64, -0.14, 0), 0.03),
  );
  const cups = SIDES.flatMap((s) => [
    at(new CylinderGeometry(0.27, 0.27, 0.14, 40).rotateZ(Math.PI / 2), s * 0.7, -0.28, 0),
    at(new CylinderGeometry(0.22, 0.22, 0.04, 40).rotateZ(Math.PI / 2), s * 0.79, -0.28, 0),
  ]);
  const cushions = SIDES.map((s) =>
    at(new TorusGeometry(0.2, 0.07, 14, 36).rotateY(Math.PI / 2), s * 0.56, -0.28, 0),
  );
  const accents = SIDES.map((s) =>
    at(new TorusGeometry(0.16, 0.015, 8, 36).rotateY(Math.PI / 2), s * 0.82, -0.28, 0),
  );
  return [
    { name: "band", color: "#2d3036", metal: 0.5, rough: 0.4, shapes: band },
    { name: "pad", color: "#cfa78b", metal: 0, rough: 0.85, shapes: pad },
    { name: "yokes", color: "#9aa0a8", metal: 0.8, rough: 0.3, shapes: yokes },
    { name: "cups", color: "#1f2227", metal: 0.7, rough: 0.3, shapes: cups },
    { name: "cushions", color: "#e8e1d6", metal: 0, rough: 0.9, shapes: cushions },
    { name: "accents", color: "#ff7a45", metal: 0.2, rough: 0.4, shapes: accents },
  ];
}

/** The headphones as a binary glTF, with one named mesh per part. */
export const buildHalo = () => buildGlb("halo", parts());
