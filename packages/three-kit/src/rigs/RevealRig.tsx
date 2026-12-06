import { useFrame, useThree } from "@react-three/fiber";
import { useRef, type ReactNode, type RefObject } from "react";
import type { Group, PerspectiveCamera } from "three";
import { SMOOTHING, type Smoothing } from "../damp.ts";
import { NARROW_WIDTH } from "./orbit.ts";
import { dampReveal, revealGoal, type RevealPose, type RevealSection } from "./reveal.ts";

/** Vertical field of view, in degrees, and distance of the fixed camera. */
export const REVEAL_FOV = 35;
export const REVEAL_DISTANCE = 9;
/** A slight nod, so the top of the object shows. */
const TILT = 0.3;
/** On a narrow screen: how far below centre the object sits (share of half the height), and how much smaller. */
const NARROW_DROP = 0.45;
const NARROW_SHRINK = 0.4;

/**
 * Moves, turns and scales its children across a fixed view, driven by a scroll progress ref. With
 * `snap` it cuts between sections.
 */
export function RevealRig({
  progress,
  sections,
  cover,
  hold,
  smoothing = "medium",
  snap = false,
  children,
}: {
  progress: RefObject<number>;
  sections: readonly RevealSection[];
  /** Scale at which the object fills the screen between two sections. */
  cover: number;
  hold?: number;
  smoothing?: Smoothing;
  snap?: boolean;
  children?: ReactNode;
}) {
  const size = useThree((state) => state.size);
  const object = useRef<Group>(null);
  const current = useRef<RevealPose>(undefined);

  useFrame((state, delta) => {
    if (sections.length === 0) return;
    const camera = state.camera as PerspectiveCamera;
    const goal = revealGoal(progress.current, sections, { cover, hold, snap }).pose;
    // The first frame starts on the goal, and the delta is capped, as in the other rigs.
    const pose =
      snap || !current.current
        ? goal
        : dampReveal(current.current, goal, Math.min(delta, 0.1), SMOOTHING[smoothing]);
    current.current = pose;

    camera.position.set(0, 0, REVEAL_DISTANCE);
    camera.lookAt(0, 0, 0);
    const aspect = size.width > 0 && size.height > 0 ? size.width / size.height : 1;
    const halfHeight = Math.tan((REVEAL_FOV * Math.PI) / 360) * REVEAL_DISTANCE;
    const halfWidth = halfHeight * aspect;
    const narrow = size.width < NARROW_WIDTH;
    // 1 while settled on a section, 0 once the object has swollen to the cover size.
    const settled = cover > 1 ? Math.min(Math.max((cover - pose.scale) / (cover - 1), 0), 1) : 1;
    // Beside the headline on wide screens. On a narrow one there is no room beside it, so the
    // object shrinks and sits below it, then swells over everything for the cover.
    const x = narrow ? 0 : pose.x * halfWidth;
    const y = narrow ? -NARROW_DROP * halfHeight * settled : 0;
    const scale = narrow ? pose.scale * (1 - NARROW_SHRINK * settled) : pose.scale;
    object.current?.position.set(x, y, 0);
    object.current?.rotation.set(TILT, (pose.turn * Math.PI) / 180, 0);
    object.current?.scale.setScalar(scale);
  });

  return <group ref={object}>{children}</group>;
}
