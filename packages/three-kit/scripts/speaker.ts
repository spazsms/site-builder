import { BoxGeometry, CylinderGeometry, SphereGeometry, TorusGeometry } from "three";
import { buildGlb, type Part } from "./glb.ts";
import { at } from "./shapes.ts";

// A pocket speaker with a loop on top, for the canvas template. Y is up, the grille faces +Z.
// The case's material is named `tint`, so colour swatches repaint it.

function parts(): Part[] {
  // Holes of the grille, inside a circle.
  const dots = [-3, -2, -1, 0, 1, 2, 3].flatMap((x) =>
    [-3, -2, -1, 0, 1, 2, 3]
      .filter((y) => x * x + y * y <= 10)
      .map((y) => at(new SphereGeometry(0.035, 10, 8), x * 0.13, y * 0.13 - 0.02, 0.4)),
  );
  const shell = (z: number) => [
    at(new CylinderGeometry(0.62, 0.62, 0.22, 48).rotateX(Math.PI / 2), 0, 0, z),
    at(new TorusGeometry(0.6, 0.11, 16, 56), 0, 0, z),
  ];
  return [
    { name: "tint", color: "#2747c7", metal: 0.2, rough: 0.45, shapes: shell(0.26) },
    { name: "back", color: "#1c2030", metal: 0.3, rough: 0.5, shapes: shell(-0.26) },
    { name: "grille", color: "#10131c", metal: 0.1, rough: 0.8, shapes: dots },
    {
      name: "driver",
      color: "#9aa0a8",
      metal: 0.8,
      rough: 0.3,
      shapes: [new CylinderGeometry(0.36, 0.36, 0.2, 40).rotateX(Math.PI / 2)],
    },
    {
      name: "loop",
      color: "#10131c",
      metal: 0.4,
      rough: 0.5,
      shapes: [
        at(new TorusGeometry(0.22, 0.055, 12, 40), 0, 0.88, 0),
        at(new BoxGeometry(0.26, 0.1, 0.16), 0, 0.68, 0),
      ],
    },
  ];
}

/** The speaker as a binary glTF, with one named mesh per part. */
export const buildSpeaker = () => buildGlb("speaker", parts());
