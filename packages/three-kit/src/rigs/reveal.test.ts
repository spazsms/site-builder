import { describe, expect, it } from "vitest";
import { SMOOTHING } from "../damp.ts";
import { dampReveal, revealFrames, revealGoal, type RevealSection } from "./reveal.ts";

const sections: RevealSection[] = [
  { align: "left", turn: 0 },
  { align: "right", turn: 120 },
  { align: "center", turn: 240 },
];
const options = { cover: 3, hold: 0.4 };

describe("reveal rig", () => {
  it("puts a cover pose between each pair of sections", () => {
    const frames = revealFrames(sections, 3);
    expect(frames).toHaveLength(5);
    expect(frames[1]!.pose).toEqual({ x: 0, turn: 60, scale: 3 });
    expect(frames[3]!.pose).toEqual({ x: 0, turn: 180, scale: 3 });
  });

  it("settles at each section on its side, at normal size", () => {
    expect(revealGoal(0, sections, options).pose).toEqual({ x: -0.45, turn: 0, scale: 1 });
    expect(revealGoal(0.5, sections, options).pose).toEqual({ x: 0.45, turn: 120, scale: 1 });
    expect(revealGoal(1, sections, options).pose).toEqual({ x: 0, turn: 240, scale: 1 });
  });

  it("is largest halfway between two sections", () => {
    const scale = (progress: number) => revealGoal(progress, sections, options).pose.scale;
    expect(scale(0.25)).toBeCloseTo(3);
    expect(scale(0.1)).toBeGreaterThan(1);
    expect(scale(0.1)).toBeLessThan(3);
  });

  it("has no cover pose when snapping, and cuts to the nearest section", () => {
    expect(revealFrames(sections, 3, true)).toHaveLength(3);
    const { pose, index } = revealGoal(0.4, sections, { ...options, snap: true });
    expect(pose).toEqual({ x: 0.45, turn: 120, scale: 1 });
    expect(index).toBe(1);
  });

  it("moves towards the goal without overshooting", () => {
    const from = { x: 0, turn: 0, scale: 1 };
    const goal = { x: 1, turn: 100, scale: 3 };
    const next = dampReveal(from, goal, 0.1, SMOOTHING.medium);
    expect(next.x).toBeGreaterThan(0);
    expect(next.x).toBeLessThan(1);
    expect(next.turn).toBeLessThan(100);
    expect(next.scale).toBeLessThan(3);
  });
});
