import { describe, expect, it } from "vitest";
import { damp, SMOOTHING } from "../damp.ts";
import { cameraPosition, dampPose, framing, orbitGoal, type OrbitStation } from "./orbit.ts";

const stations: OrbitStation[] = [
  { az: 0, polar: 90, radius: 10, target: [0, 0, 0], side: "left" },
  { az: 90, polar: 45, radius: 6, target: [1, 0, 0], side: "right" },
];
const close = (actual: number[], expected: number[]) =>
  actual.forEach((value, i) => expect(value).toBeCloseTo(expected[i]!));

describe("orbit rig", () => {
  it("goes from the first station to the last, turning the card side with it", () => {
    expect(orbitGoal(0, stations).pose).toMatchObject({ az: 0, radius: 10, side: 1 });
    expect(orbitGoal(1, stations).pose).toMatchObject({ az: 90, radius: 6, side: -1 });
    expect(orbitGoal(0.5, stations).pose).toMatchObject({ az: 45, radius: 8, side: 0 });
  });

  it("snaps to the nearest station", () => {
    const near = orbitGoal(0.4, stations, { snap: true });
    expect(near.pose.az).toBe(0);
    expect(orbitGoal(0.6, stations, { snap: true }).index).toBe(1);
  });

  it("stays put with a single station", () => {
    expect(orbitGoal(0.7, [stations[0]!]).pose.az).toBe(0);
  });

  it("places the camera by azimuth and polar angle around the target", () => {
    close(cameraPosition(orbitGoal(0, stations).pose), [0, 0, 10]);
    const h = 6 * Math.SQRT1_2;
    close(cameraPosition(orbitGoal(1, stations).pose), [1 + h, h, 0]);
    close(cameraPosition(orbitGoal(0, stations).pose, 2), [0, 0, 20]);
  });

  it("damps by the same amount per second at any frame rate", () => {
    const once = damp(0, 100, 0.1, SMOOTHING.medium);
    const twice = damp(damp(0, 100, 0.05, SMOOTHING.medium), 100, 0.05, SMOOTHING.medium);
    expect(twice).toBeCloseTo(once);
    expect(once).toBeGreaterThan(damp(0, 100, 0.1, SMOOTHING.high));
    const from = orbitGoal(0, stations).pose;
    const to = orbitGoal(1, stations).pose;
    expect(dampPose(from, to, 10, SMOOTHING.low).target[0]).toBeCloseTo(1);
    expect(dampPose(from, to, 0, SMOOTHING.low)).toEqual(from);
  });

  it("moves the picture away from the card on wide screens and up on narrow ones", () => {
    // A negative x offset slides the picture right, away from a card on the left.
    expect(framing(1000, 500, 1)).toEqual({ distance: 1, x: -200, y: 0 });
    expect(framing(1000, 500, -1).x).toBe(200);
    expect(framing(400, 800, 1)).toEqual({ distance: 2, x: 0, y: 144 });
    expect(framing(200, 1000, 1).distance).toBe(2.4);
    expect(framing(0, 0, 1).distance).toBe(1);
  });
});
