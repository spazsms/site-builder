import { cameraControl, poseFromCamera, worldPosition } from "@site-builder/renderer";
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
  sectionId,
  route,
  milestones,
  camera: offset,
  hold,
  smoothing = "medium",
  snap = false,
  children,
}: {
  progress: RefObject<number>;
  /** The section this rig draws. Lets the studio's orbit mode take the camera and read it back. */
  sectionId?: string;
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
    // Orbit mode (studio only): a free camera around the chase camera's look-at point, while the
    // object stays where the scroll puts it.
    const chase = poseFromCamera(place.camera, place.look);
    const manual = sectionId ? cameraControl.override(sectionId, chase) : null;
    const position = manual ? worldPosition(manual) : place.camera;
    camera.position.set(...position);
    camera.lookAt(...(manual ? manual.target : place.look));
    if (sectionId) cameraControl.report(sectionId, manual ?? chase, { position, u: pose.u });
    camera.setViewOffset(size.width, size.height, x, y, size.width, size.height);
  });

  return <group ref={object}>{children}</group>;
}
