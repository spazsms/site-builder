import { useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef, type ReactNode, type RefObject } from "react";
import type { Group, PerspectiveCamera } from "three";
import { SMOOTHING, type Smoothing } from "../damp.ts";
import {
  buildRoute,
  chaseCamera,
  dampJourney,
  journeyGoal,
  type ChaseOffset,
  type JourneyMilestone,
  type JourneyPose,
} from "./journey.ts";
import { framing, type Vec3 } from "./orbit.ts";

/**
 * Flies its children along a route and chases them with the view's camera, driven by a scroll
 * progress ref. With `snap` it cuts between milestones.
 */
export function JourneyRig({
  progress,
  route,
  milestones,
  camera: offset,
  hold,
  smoothing = "medium",
  snap = false,
  children,
}: {
  progress: RefObject<number>;
  route: readonly Vec3[];
  milestones: readonly JourneyMilestone[];
  camera: ChaseOffset;
  hold?: number;
  smoothing?: Smoothing;
  snap?: boolean;
  children?: ReactNode;
}) {
  const size = useThree((state) => state.size);
  const curve = useMemo(() => buildRoute(route), [route]);
  const object = useRef<Group>(null);
  const current = useRef<JourneyPose>(undefined);

  useFrame((state, delta) => {
    if (milestones.length === 0 || route.length < 2) return;
    const camera = state.camera as PerspectiveCamera;
    const goal = journeyGoal(progress.current, milestones, { hold, snap }).pose;
    // The first frame starts on the goal, and the delta is capped, as in the orbit rig.
    const pose =
      snap || !current.current
        ? goal
        : dampJourney(current.current, goal, Math.min(delta, 0.1), SMOOTHING[smoothing]);
    current.current = pose;
    const { distance, x, y } = framing(size.width, size.height, pose.side);
    const place = chaseCamera(curve, pose.u, {
      back: offset.back * distance,
      up: offset.up * distance,
    });
    object.current?.position.set(...place.position);
    object.current?.lookAt(...place.heading);
    camera.position.set(...place.camera);
    camera.lookAt(...place.look);
    camera.setViewOffset(size.width, size.height, x, y, size.width, size.height);
  });

  return <group ref={object}>{children}</group>;
}
