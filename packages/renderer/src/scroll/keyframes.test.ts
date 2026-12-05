import { describe, expect, it } from "vitest";
import { keyframes, smoothstep } from "./keyframes";
import { trackProgress } from "./trackProgress";

const frames = [
  { pose: { az: 0, target: [0, 0, 0] } },
  { pose: { az: 100, target: [1, 2, 3] } },
  { pose: { az: 200, target: [1, 2, 3] } },
];
const az = (progress: number, options = {}) => keyframes(progress, frames, options).pose.az;

describe("keyframes", () => {
  it("starts and ends exactly on the outer frames, clamping beyond them", () => {
    expect([az(-1), az(0), az(1), az(2), az(Number.NaN)]).toEqual([0, 0, 200, 200, 0]);
  });

  it("holds at each frame for half the hold on either side", () => {
    // Two segments, hold 0.3: parked within 0.15 of a segment, 0.075 of the whole track.
    expect(az(0.07)).toBe(0);
    expect(az(0.43)).toBe(100);
    expect(az(0.57)).toBe(100);
    expect(az(0.08)).toBeGreaterThan(0);
    expect(az(0.42)).toBeLessThan(100);
  });

  it("eases halfway to the midpoint, arrays included, and reports the position", () => {
    const { pose, index } = keyframes(0.25, frames);
    expect(pose.az).toBeCloseTo(50);
    expect(pose.target).toEqual([0.5, 1, 1.5]);
    expect(index).toBe(0.5);
  });

  it("lets a frame set its own hold", () => {
    const held = [
      { pose: { x: 0 }, hold: 1 },
      { pose: { x: 10 }, hold: 0 },
    ];
    expect(keyframes(0.5, held).pose.x).toBe(0);
    expect(keyframes(1, held).pose.x).toBe(10);
  });

  it("cuts halfway when the holds leave no room to move", () => {
    expect([az(0.24, { hold: 1 }), az(0.26, { hold: 1 })]).toEqual([0, 100]);
  });

  it("snaps to the nearest frame, position included", () => {
    const at = (progress: number) => keyframes(progress, frames, { snap: true });
    expect([at(0.24).pose.az, at(0.26).pose.az, at(0.9).pose.az]).toEqual([0, 100, 200]);
    expect(at(0.26).index).toBe(1);
  });

  it("accepts a custom ease and a single frame, and refuses none", () => {
    expect(az(0.25, { hold: 0, ease: (t: number) => t })).toBe(50);
    expect(keyframes(0.7, [frames[1]!]).pose.az).toBe(100);
    expect(() => keyframes(0, [])).toThrow(/at least one frame/);
  });
});

describe("smoothstep", () => {
  it("clamps and is symmetric", () => {
    expect([smoothstep(-1), smoothstep(0.5), smoothstep(2)]).toEqual([0, 0.5, 1]);
  });
});

describe("trackProgress", () => {
  it("runs 0 to 1 while the stage is stuck", () => {
    // A 3000 px track in a 1000 px window scrolls 2000 px.
    expect([500, 0, -1000, -2000, -2500].map((top) => trackProgress(top, 3000, 1000))).toEqual([
      0, 0, 0.5, 1, 1,
    ]);
  });

  it("stays at 0 for a track no taller than the window", () => {
    expect(trackProgress(-100, 800, 1000)).toBe(0);
  });
});
