import {
  BoxGeometry,
  CapsuleGeometry,
  ConeGeometry,
  CylinderGeometry,
  SphereGeometry,
  TorusGeometry,
} from "three";
import { buildGlb, type Part } from "./glb.ts";
import { at } from "./shapes.ts";

// A small delta-wing courier glider for the journey template. Y is up and the nose points +Z.
// It is flat on purpose: the journey scene puts its floor just under the route, so a low model
// lands on the pad where a tall one would sink into it.

/** A flat triangle with one corner on +Z: a three-sided cone squashed to a plate. */
const plate = (radius: number, spread: number, thickness: number) =>
  new ConeGeometry(radius, 1, 3, 1).scale(spread, thickness, 1);

function parts(): Part[] {
  const fuselage = [new CapsuleGeometry(0.11, 0.9, 6, 20).rotateX(Math.PI / 2)];
  const wings = [at(plate(0.8, 1.3, 0.07), 0, -0.02, -0.05)];
  const tail = [
    at(new BoxGeometry(0.03, 0.3, 0.3), 0, 0.16, -0.46),
    at(plate(0.32, 1.4, 0.05), 0, 0.02, -0.5),
  ];
  const canopy = [at(new SphereGeometry(0.12, 24, 16).scale(0.9, 0.7, 1.7), 0, 0.09, 0.2)];
  const engine = [
    at(new CylinderGeometry(0.08, 0.1, 0.22, 20).rotateX(Math.PI / 2), 0, 0, -0.56),
    at(new TorusGeometry(0.09, 0.015, 8, 24), 0, 0, -0.68),
  ];
  const cargo = [
    at(new BoxGeometry(0.22, 0.14, 0.42), 0, -0.17, 0),
    at(new BoxGeometry(0.24, 0.02, 0.06), 0, -0.17, 0),
  ];
  const trim = [-1, 1].map((s) => at(new BoxGeometry(0.03, 0.04, 0.34), s * 0.66, 0.01, -0.28));
  return [
    { name: "fuselage", color: "#eceff3", metal: 0.1, rough: 0.4, shapes: fuselage },
    { name: "wings", color: "#6f819a", metal: 0.2, rough: 0.5, shapes: wings },
    { name: "tail", color: "#4d5b70", metal: 0.2, rough: 0.5, shapes: tail },
    { name: "canopy", color: "#1b2430", metal: 0.8, rough: 0.2, shapes: canopy },
    { name: "engine", color: "#6b7480", metal: 0.8, rough: 0.35, shapes: engine },
    { name: "cargo", color: "#ff9f43", metal: 0.1, rough: 0.6, shapes: cargo },
    { name: "trim", color: "#3dd6c3", metal: 0.2, rough: 0.4, shapes: trim },
  ];
}

/** The glider as a binary glTF, with one named mesh per part. */
export const buildSwift = () => buildGlb("swift", parts());
