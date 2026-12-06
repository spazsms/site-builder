import { describe, expect, it } from "vitest";
import { SMOOTHING } from "../damp.ts";
import {
  buildRoute,
  chaseCamera,
  dampJourney,
  journeyGoal,
  type JourneyMilestone,
} from "./journey.ts";
import type { Vec3 } from "./orbit.ts";

const milestones: JourneyMilestone[] = [
  { at: 0, side: "left" },
  { at: 0.4, side: "right" },
  { at: 1, side: "left" },
];
const straight: Vec3[] = [
  [0, 0, 0],
  [0, 0, -10],
  [0, 0, -20],
];
const close = (actual: number[], expected: number[]) =>
  actual.forEach((value, i) => expect(value).toBeCloseTo(expected[i]!));

describe("journey rig", () => {
  it("runs from the first milestone to the last, turning the card side with it", () => {
    expect(journeyGoal(0, milestones).pose).toMatchObject({ u: 0, side: 1 });
    expect(journeyGoal(0.5, milestones).pose).toMatchObject({ u: 0.4, side: -1 });
    expect(journeyGoal(1, milestones).pose).toMatchObject({ u: 1, side: 1 });
  });

  it("parks at a milestone and moves between them", () => {
    const parked = journeyGoal(0.52, milestones, { hold: 0.4 }).pose.u;
    expect(parked).toBeCloseTo(0.4, 1);
    const moving = journeyGoal(0.75, milestones, { hold: 0.4 }).pose.u;
    expect(moving).toBeGreaterThan(0.4);
    expect(moving).toBeLessThan(1);
  });

  it("snaps to the nearest milestone", () => {
    expect(journeyGoal(0.4, milestones, { snap: true }).pose.u).toBe(0.4);
    expect(journeyGoal(0.8, milestones, { snap: true }).index).toBe(2);
  });

  it("stays put with a single milestone", () => {
    expect(journeyGoal(0.7, [milestones[1]!]).pose.u).toBe(0.4);
  });

  it("ends the route at its first and last point", () => {
    const route = buildRoute(straight);
    close(chaseCamera(route, 0, { back: 6, up: 2 }).position, [0, 0, 0]);
    close(chaseCamera(route, 1, { back: 6, up: 2 }).position, [0, 0, -20]);
  });

  it("clamps a position past either end", () => {
    const route = buildRoute(straight);
    close(chaseCamera(route, 1.4, { back: 6, up: 2 }).position, [0, 0, -20]);
    close(chaseCamera(route, -1, { back: 6, up: 2 }).position, [0, 0, 0]);
  });

  it("puts the camera behind and above the object, which heads along the route", () => {
    const route = buildRoute(straight);
    const { position, heading, camera, look } = chaseCamera(route, 0.5, { back: 6, up: 2 });
    close(position, [0, 0, -10]);
    close(heading, [0, 0, -11]);
    close(camera, [0, 2, -4]);
    close(look, [0, 0, -12]);
  });

  it("moves evenly along a curved route", () => {
    const route = buildRoute([
      [0, 0, 0],
      [8, 0, -2],
      [0, 0, -12],
      [-8, 0, -30],
    ]);
    const at = (u: number) => chaseCamera(route, u, { back: 0, up: 0 }).position;
    const gap = (a: number, b: number) =>
      Math.hypot(...(at(a).map((v, i) => v - at(b)[i]!) as Vec3));
    expect(gap(0.1, 0.2)).toBeCloseTo(gap(0.7, 0.8), 0);
  });

  it("eases a pose toward its goal without overshooting", () => {
    const next = dampJourney({ u: 0, side: 1 }, { u: 1, side: -1 }, 0.016, SMOOTHING.medium);
    expect(next.u).toBeGreaterThan(0);
    expect(next.u).toBeLessThan(1);
    expect(next.side).toBeLessThan(1);
  });
});
