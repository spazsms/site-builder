import {
  BoxGeometry,
  CylinderGeometry,
  LatheGeometry,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from "three";
import { buildGlb, type Part } from "./glb.ts";
import { at, rod } from "./shapes.ts";

// A hot-air balloon with a basket, for the journey template. Y is up and the lamp on the basket
// faces +Z. Drawn close to the normalised size.

const TOP = 1.15;
const BOTTOM = -0.1;
/** Envelope radius at a height: a pear that narrows to a mouth at the bottom and closes at the top. */
const radiusAt = (y: number) => {
  const t = (y - BOTTOM) / (TOP - BOTTOM);
  return Math.max(0.14, 0.56 * Math.sin(Math.PI * t) ** 0.7);
};

function parts(): Part[] {
  const profile = Array.from({ length: 21 }, (_, i) => {
    const y = BOTTOM + ((TOP - BOTTOM) * i) / 20;
    return new Vector2(i === 20 ? 0 : radiusAt(y), y);
  });
  const envelope = new LatheGeometry(profile, 40);
  const trim = [0.25, 0.5, 0.75].map((t) => {
    const y = BOTTOM + (TOP - BOTTOM) * t;
    return at(new TorusGeometry(radiusAt(y) + 0.005, 0.018, 8, 48).rotateX(Math.PI / 2), 0, y, 0);
  });
  const corners = [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
  ] as const;
  const ropes = corners.map(([x, z]) =>
    rod(
      new Vector3(x * 0.12, BOTTOM + 0.02, z * 0.12),
      new Vector3(x * 0.16, -0.42, z * 0.16),
      0.012,
    ),
  );
  const basket = [
    at(new BoxGeometry(0.4, 0.24, 0.4), 0, -0.55, 0),
    at(new BoxGeometry(0.44, 0.03, 0.44), 0, -0.42, 0),
  ];
  const burner = [at(new CylinderGeometry(0.05, 0.08, 0.1, 16), 0, -0.2, 0)];
  const lamp = [at(new SphereGeometry(0.07, 20, 14), 0, -0.55, 0.23)];
  return [
    { name: "envelope", color: "#e0603a", metal: 0.05, rough: 0.65, shapes: [envelope] },
    { name: "trim", color: "#f3ead7", metal: 0.05, rough: 0.6, shapes: trim },
    { name: "ropes", color: "#3b3430", metal: 0.1, rough: 0.8, shapes: ropes },
    { name: "basket", color: "#8a5a35", metal: 0.05, rough: 0.85, shapes: basket },
    { name: "burner", color: "#7d8288", metal: 0.8, rough: 0.3, shapes: burner },
    { name: "lamp", color: "#ffd27a", metal: 0, rough: 0.3, shapes: lamp },
  ];
}

/** The balloon as a binary glTF, with one named mesh per part. */
export const buildLantern = () => buildGlb("lantern", parts());
