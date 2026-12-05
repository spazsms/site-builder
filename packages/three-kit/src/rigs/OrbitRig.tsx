import { useFrame, useThree } from "@react-three/fiber";
import { useRef, type RefObject } from "react";
import type { PerspectiveCamera } from "three";
import { SMOOTHING, type Smoothing } from "../damp.ts";
import {
  cameraPosition,
  dampPose,
  framing,
  orbitGoal,
  type OrbitPose,
  type OrbitStation,
} from "./orbit.ts";

/** Drives the view's camera from a scroll progress ref. With `snap` it cuts between stations. */
export function OrbitRig({
  progress,
  stations,
  hold,
  smoothing = "medium",
  snap = false,
}: {
  progress: RefObject<number>;
  stations: readonly OrbitStation[];
  hold?: number;
  smoothing?: Smoothing;
  snap?: boolean;
}) {
  const size = useThree((state) => state.size);
  const current = useRef<OrbitPose>(undefined);

  useFrame((state, delta) => {
    if (stations.length === 0) return;
    const camera = state.camera as PerspectiveCamera;
    const goal = orbitGoal(progress.current, stations, { hold, snap }).pose;
    // The first frame starts on the goal, so the camera never swoops in from nowhere. The delta is
    // capped so a tab coming back to the front does not jump.
    const pose =
      snap || !current.current
        ? goal
        : dampPose(current.current, goal, Math.min(delta, 0.1), SMOOTHING[smoothing]);
    current.current = pose;
    const { distance, x, y } = framing(size.width, size.height, pose.side);
    camera.position.set(...cameraPosition(pose, distance));
    camera.lookAt(...pose.target);
    camera.setViewOffset(size.width, size.height, x, y, size.width, size.height);
  });

  return null;
}
