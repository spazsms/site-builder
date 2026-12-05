import { keyframes } from "@site-builder/renderer";
import { damp } from "../damp.ts";

export type Vec3 = [number, number, number];

export interface OrbitStation {
  /** Degrees around the model, 0 in front of it. Cumulative, so 360 is a full turn. */
  az: number;
  /** Degrees down from straight above: 90 is level. */
  polar: number;
  radius: number;
  target: Vec3;
  /** Where this station's text card sits. */
  side: "left" | "right";
}

export interface OrbitPose {
  az: number;
  polar: number;
  radius: number;
  target: Vec3;
  /** 1 with the card on the left, -1 with it on the right, between while moving. */
  side: number;
}

/** Below this width the cards sit under the model instead of beside it. */
export const NARROW_WIDTH = 768;

/** Where the camera should be at a scroll progress of 0..1, and the position between stations. */
export function orbitGoal(
  progress: number,
  stations: readonly OrbitStation[],
  options: { hold?: number; snap?: boolean } = {},
): { pose: OrbitPose; index: number } {
  const frames = stations.map(({ az, polar, radius, target, side }) => ({
    pose: { az, polar, radius, target, side: side === "left" ? 1 : -1 },
  }));
  const { pose, index } = keyframes(progress, frames, options);
  return { pose, index };
}

export function dampPose(
  current: OrbitPose,
  goal: OrbitPose,
  delta: number,
  rate: number,
): OrbitPose {
  const step = (a: number, b: number) => damp(a, b, delta, rate);
  return {
    az: step(current.az, goal.az),
    polar: step(current.polar, goal.polar),
    radius: step(current.radius, goal.radius),
    target: [
      step(current.target[0], goal.target[0]),
      step(current.target[1], goal.target[1]),
      step(current.target[2], goal.target[2]),
    ],
    side: step(current.side, goal.side),
  };
}

export function cameraPosition({ az, polar, radius, target }: OrbitPose, distance = 1): Vec3 {
  const theta = (az * Math.PI) / 180;
  const phi = (polar * Math.PI) / 180;
  const r = radius * distance;
  return [
    target[0] + r * Math.sin(phi) * Math.sin(theta),
    target[1] + r * Math.cos(phi),
    target[2] + r * Math.sin(phi) * Math.cos(theta),
  ];
}

/**
 * Fits an authored station to a viewport. `distance` pulls back on narrow screens so the model
 * fits; `x` and `y` are a camera view offset in pixels that moves the picture away from the card.
 */
export function framing(width: number, height: number, side: number) {
  const aspect = width > 0 && height > 0 ? width / height : 1;
  const narrow = width < NARROW_WIDTH;
  return {
    distance: Math.min(Math.max(1 / aspect, 1), 2.4),
    x: narrow ? 0 : -side * width * 0.2,
    y: narrow ? height * 0.18 : 0,
  };
}
