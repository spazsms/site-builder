import { describe, expect, it } from "vitest";
import {
  createCameraControl,
  orbitBy,
  panBy,
  poseFromCamera,
  roundPose,
  worldPosition,
  zoomBy,
  type CameraPose,
} from "./camera-control";

const station: CameraPose = { az: 12, polar: 96, radius: 5.4, target: [0, -0.2, 0.4] };
const goal = { az: 0, polar: 90, radius: 10, target: [0, 0, 0] } satisfies CameraPose;

describe("camera control", () => {
  it("captures the same values for a station it was parked at", () => {
    const control = createCameraControl();
    control.report("orbit", station);
    control.enter("orbit");
    expect(control.override("orbit", station)).toEqual(station);
    expect(control.capture("orbit")).toEqual(station);
  });

  it("orbits to another station and captures exactly its values", () => {
    const control = createCameraControl();
    const next: CameraPose = { az: 70, polar: 40, radius: 7, target: [0.8, 0.3, 0] };
    control.enter("orbit");
    control.override("orbit", station);
    // Drag by the angle difference, then zoom by the distance ratio.
    control.change((pose) => orbitBy(pose, station.az - next.az, station.polar - next.polar));
    control.change((pose) => zoomBy(pose, next.radius / station.radius));
    control.change((pose) => ({ ...pose, target: next.target }));
    expect(control.capture("orbit")).toEqual(next);
  });

  it("starts the hand-driven pose from the drawn one, and from the goal when nothing was drawn", () => {
    const control = createCameraControl();
    control.report("a", station);
    control.enter("a");
    expect(control.override("a", goal)).toEqual(station);
    control.enter("b");
    expect(control.override("b", goal)).toEqual(goal);
  });

  it("only overrides the section in orbit mode, and captures the drawn pose otherwise", () => {
    const control = createCameraControl();
    control.report("a", station);
    expect(control.override("a", goal)).toBeNull();
    expect(control.capture("a")).toEqual(station);
    expect(control.capture("never")).toBeNull();
    control.enter("a");
    control.enter(null);
    expect(control.override("a", goal)).toBeNull();
  });

  it("keeps every angle inside the station schema's range", () => {
    expect(orbitBy(goal, 0, -1000).polar).toBe(179);
    expect(orbitBy(goal, 0, 1000).polar).toBe(1);
    expect(zoomBy(goal, 0.0001).radius).toBe(0.5);
    expect(zoomBy(goal, 1000).radius).toBe(100);
    expect(panBy({ ...goal, radius: 100 }, 5, 0).target[0]).toBe(100);
  });

  it("pans across the view without changing the distance to it", () => {
    // Looking down -z from the front: a pan right moves the target along +x.
    const moved = panBy(goal, 0.1, 0);
    expect(moved.target[0]).toBeCloseTo(1);
    expect(moved.target[1]).toBeCloseTo(0);
    const up = panBy(goal, 0, 0.1);
    expect(up.target[1]).toBeCloseTo(1);
    expect(worldPosition(goal)[2]).toBeCloseTo(10);
  });

  it("rounds a capture to a tenth of a degree and a hundredth of a unit", () => {
    expect(
      roundPose({ az: 12.34567, polar: 96.04, radius: 5.4321, target: [0.123456, -0.2, 0.4999] }),
    ).toEqual({ az: 12.3, polar: 96, radius: 5.43, target: [0.12, -0.2, 0.5] });
  });

  it("tells subscribers when orbit mode changes", () => {
    const control = createCameraControl();
    let calls = 0;
    const stop = control.subscribe(() => calls++);
    control.enter("a");
    control.enter("a");
    control.enter(null);
    stop();
    control.enter("b");
    expect(calls).toBe(2);
  });

  it("turns a camera position and look-at into the pose that gives it back", () => {
    const pose = poseFromCamera([3, 4, 5], [1, 1, 1]);
    const back = worldPosition(pose);
    expect(back[0]).toBeCloseTo(3);
    expect(back[1]).toBeCloseTo(4);
    expect(back[2]).toBeCloseTo(5);
    expect(pose.target).toEqual([1, 1, 1]);
    // Straight above: no azimuth to speak of, and polar stays inside the schema's range.
    expect(poseFromCamera([0, 9, 0], [0, 0, 0])).toMatchObject({ az: 0, polar: 1 });
  });

  it("reports where the camera is and how far along a route", () => {
    const control = createCameraControl();
    expect(control.details("a")).toBeNull();
    control.report("a", station, { position: [1.234, 2, 3], u: 0.4567 });
    expect(control.details("a")).toEqual({ position: [1.23, 2, 3], u: 0.457 });
    control.report("b", goal);
    expect(control.details("b")).toEqual({ position: [0, 0, 10] });
    // In orbit mode the position follows the hand-driven pose.
    control.enter("b");
    control.override("b", goal);
    control.change((pose) => zoomBy(pose, 0.5));
    expect(control.details("b")?.position[2]).toBeCloseTo(5);
  });
});
