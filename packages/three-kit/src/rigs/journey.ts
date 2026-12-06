import { keyframes } from "@site-builder/renderer";
import { CatmullRomCurve3, Vector3 } from "three";
import { damp } from "../damp.ts";
import type { Vec3 } from "./orbit.ts";

export interface JourneyMilestone {
  /** Where on the route the object parks, 0 at the start and 1 at the destination. */
  at: number;
  /** Where this milestone's text card sits. */
  side: "left" | "right";
}

export interface JourneyPose {
  /** Position along the route, 0..1. */
  u: number;
  /** 1 with the card on the left, -1 with it on the right, between while moving. */
  side: number;
}

export interface ChaseOffset {
  /** Distance behind the object. */
  back: number;
  /** Height above the object. */
  up: number;
}

export function buildRoute(points: readonly Vec3[]): CatmullRomCurve3 {
  return new CatmullRomCurve3(
    points.map((point) => new Vector3(...point)),
    false,
    "centripetal",
  );
}

/** Where the object should be at a scroll progress of 0..1. The milestones are spread evenly. */
export function journeyGoal(
  progress: number,
  milestones: readonly JourneyMilestone[],
  options: { hold?: number; snap?: boolean } = {},
): { pose: JourneyPose; index: number } {
  const frames = milestones.map(({ at, side }) => ({
    pose: { u: at, side: side === "left" ? 1 : -1 },
  }));
  const { pose, index } = keyframes(progress, frames, options);
  return { pose, index };
}

export function dampJourney(
  current: JourneyPose,
  goal: JourneyPose,
  delta: number,
  rate: number,
): JourneyPose {
  return {
    u: damp(current.u, goal.u, delta, rate),
    side: damp(current.side, goal.side, delta, rate),
  };
}

const UP = new Vector3(0, 1, 0);
const clamp01 = (value: number) => Math.min(Math.max(value, 0), 1);

/**
 * The object's place on the route and the camera that chases it. The object heads along the
 * tangent; the camera sits behind and above it, looking a little ahead of it.
 */
export function chaseCamera(route: CatmullRomCurve3, u: number, { back, up }: ChaseOffset) {
  const at = clamp01(u);
  const point = route.getPointAt(at);
  // At the very end `getTangentAt` still gives the heading, so the object does not spin there.
  const tangent = route.getTangentAt(at);
  const toVec3 = (vector: Vector3): Vec3 => [vector.x, vector.y, vector.z];
  return {
    position: toVec3(point),
    heading: toVec3(point.clone().add(tangent)),
    camera: toVec3(point.clone().addScaledVector(tangent, -back).addScaledVector(UP, up)),
    look: toVec3(point.clone().addScaledVector(tangent, 2)),
  };
}
