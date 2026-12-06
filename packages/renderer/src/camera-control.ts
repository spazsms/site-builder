/**
 * Orbit mode: the studio's way to move a scene block's camera by hand and read the result back.
 * No three.js here, so the preview can import it without pulling the 3D code into its bundle.
 * A scene rig asks `cameraControl.override(sectionId, goal)` every frame; while orbit mode is on
 * for that section it gets the hand-driven pose, otherwise null and it follows the scroll.
 */

export type CameraTarget = [number, number, number];

/** A camera placed by angles around a target, the same shape as a `scene.orbit` station. */
export interface CameraPose {
  /** Degrees around the target, 0 in front. Cumulative, so 360 is a full turn. */
  az: number;
  /** Degrees down from straight above: 90 is level. */
  polar: number;
  radius: number;
  target: CameraTarget;
}

/** The limits of the `scene.orbit` station schema, so a captured pose always validates. */
export const LIMITS = { az: 3600, polar: [1, 179], radius: [0.5, 100], target: 100 } as const;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
const rad = (degrees: number) => (degrees * Math.PI) / 180;
const round = (value: number, places: number) => {
  const scale = 10 ** places;
  return Math.round(value * scale) / scale;
};

/** Drag by `dx`, `dy` degrees: left and right turn around the target, up and down tilt. */
export function orbitBy(pose: CameraPose, dx: number, dy: number): CameraPose {
  return {
    ...pose,
    az: clamp(pose.az - dx, -LIMITS.az, LIMITS.az),
    polar: clamp(pose.polar - dy, LIMITS.polar[0], LIMITS.polar[1]),
  };
}

/** Scales the distance: a factor under 1 moves closer. */
export function zoomBy(pose: CameraPose, factor: number): CameraPose {
  return { ...pose, radius: clamp(pose.radius * factor, LIMITS.radius[0], LIMITS.radius[1]) };
}

/** Slides the target across the view: `dx` right and `dy` up, in fractions of the distance. */
export function panBy(pose: CameraPose, dx: number, dy: number): CameraPose {
  const theta = rad(pose.az);
  const phi = rad(pose.polar);
  const right = [Math.cos(theta), 0, -Math.sin(theta)];
  const up = [-Math.cos(phi) * Math.sin(theta), Math.sin(phi), -Math.cos(phi) * Math.cos(theta)];
  const move = (axis: number) =>
    clamp(
      pose.target[axis]! + pose.radius * (dx * right[axis]! + dy * up[axis]!),
      -LIMITS.target,
      LIMITS.target,
    );
  return { ...pose, target: [move(0), move(1), move(2)] };
}

/** Where the camera sits in the world. */
export function worldPosition({ az, polar, radius, target }: CameraPose): CameraTarget {
  const theta = rad(az);
  const phi = rad(polar);
  return [
    target[0] + radius * Math.sin(phi) * Math.sin(theta),
    target[1] + radius * Math.cos(phi),
    target[2] + radius * Math.sin(phi) * Math.cos(theta),
  ];
}

/**
 * The pose that looks from `position` at `look`. A camera straight above or below its target has no
 * azimuth, so it keeps 0 there; polar is held inside the station schema's range.
 */
export function poseFromCamera(position: CameraTarget, look: CameraTarget): CameraPose {
  const dx = position[0] - look[0];
  const dy = position[1] - look[1];
  const dz = position[2] - look[2];
  const radius = Math.max(Math.hypot(dx, dy, dz), LIMITS.radius[0]);
  const polar = (Math.acos(clamp(dy / radius, -1, 1)) * 180) / Math.PI;
  return {
    az: dx === 0 && dz === 0 ? 0 : (Math.atan2(dx, dz) * 180) / Math.PI,
    polar: clamp(polar, LIMITS.polar[0], LIMITS.polar[1]),
    radius: Math.min(radius, LIMITS.radius[1]),
    target: [...look],
  };
}

/** Extra facts a rig reports with its pose: where the camera is, and how far along a route (journey). */
export interface CameraExtra {
  position?: CameraTarget;
  u?: number;
}

/** What a person would type: a tenth of a degree, a hundredth of a unit. */
export function roundPose(pose: CameraPose): CameraPose {
  return {
    az: round(pose.az, 1),
    polar: round(pose.polar, 1),
    radius: round(pose.radius, 2),
    target: pose.target.map((value) => round(value, 2)) as CameraTarget,
  };
}

const copy = (pose: CameraPose): CameraPose => ({ ...pose, target: [...pose.target] });

export function createCameraControl() {
  let active: string | null = null;
  // The hand-driven pose of the active section. Null until the rig has adopted its first frame.
  let manual: CameraPose | null = null;
  // The last pose each rig drew, so a capture works with orbit mode off too.
  const drawn = new Map<string, { pose: CameraPose; extra: CameraExtra }>();
  const listeners = new Set<() => void>();
  const publish = () => listeners.forEach((listener) => listener());

  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /** The section in orbit mode, or null. */
    active: () => active,
    /** Turns orbit mode on for one section, or off with null. */
    enter(sectionId: string | null) {
      if (sectionId === active) return;
      active = sectionId;
      // The rig starts the hand-driven pose from where it was drawn, so nothing jumps.
      manual = sectionId ? (drawn.get(sectionId)?.pose ?? null) : null;
      publish();
    },
    /**
     * Called by a rig each frame with the pose the scroll asks for. While `sectionId` is in orbit
     * mode it returns the hand-driven pose (starting at `goal`); otherwise null.
     */
    override(sectionId: string, goal: CameraPose): CameraPose | null {
      if (sectionId !== active) return null;
      manual ??= copy(goal);
      return manual;
    },
    /** Called by a rig after each frame with the pose it drew. */
    report(sectionId: string, pose: CameraPose, extra: CameraExtra = {}) {
      drawn.set(sectionId, { pose, extra });
    },
    /** Applies a drag, zoom or pan to the active section. No-op until the rig has started it. */
    change(update: (pose: CameraPose) => CameraPose) {
      if (manual) manual = update(manual);
    },
    /** The camera of a section as numbers a person would type, or null if it never drew. */
    capture(sectionId: string): CameraPose | null {
      const pose = sectionId === active && manual ? manual : drawn.get(sectionId)?.pose;
      return pose ? roundPose(pose) : null;
    },
    /**
     * Where the section's camera is in the world (rounded to 0.01) and, for a journey, how far the
     * object is along its route. Null if the rig never drew.
     */
    details(sectionId: string): { position: CameraTarget; u?: number } | null {
      const shown = drawn.get(sectionId);
      if (!shown) return null;
      const pose = sectionId === active && manual ? manual : shown.pose;
      const position =
        sectionId === active && manual
          ? worldPosition(manual)
          : (shown.extra.position ?? worldPosition(pose));
      return {
        position: position.map((value) => round(value, 2)) as CameraTarget,
        ...(shown.extra.u === undefined ? {} : { u: round(shown.extra.u, 3) }),
      };
    },
  };
}

export const cameraControl = createCameraControl();
