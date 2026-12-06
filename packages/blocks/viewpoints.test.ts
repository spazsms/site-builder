import { describe, expect, it } from "vitest";
import { parkedAt, viewpointListOf, viewpointsOf } from "./viewpoints";

describe("viewpointsOf", () => {
  it("spreads a scene.orbit's stations evenly, first at 0 and last at 1", () => {
    const stops = viewpointsOf({
      type: "scene.orbit",
      props: { stations: [{ label: "Intro" }, { label: "Camera" }, { label: "Rotors" }] },
    });
    expect(stops).toEqual([
      { label: "Intro", progress: 0 },
      { label: "Camera", progress: 0.5 },
      { label: "Rotors", progress: 1 },
    ]);
  });

  it("reads a scene.journey's milestones", () => {
    const stops = viewpointsOf({
      type: "scene.journey",
      props: { milestones: [{ label: "Take off" }, { label: "Land" }] },
    });
    expect(stops.map((stop) => stop.label)).toEqual(["Take off", "Land"]);
  });

  it("gives other blocks, missing lists and a single stop sensible results", () => {
    expect(viewpointsOf({ type: "content.hero", props: { stations: [{ label: "x" }] } })).toEqual(
      [],
    );
    expect(viewpointsOf({ type: "scene.orbit", props: {} })).toEqual([]);
    expect(viewpointsOf({ type: "scene.orbit", props: { stations: [{}] } })).toEqual([
      { label: "Viewpoint 1", progress: 0 },
    ]);
  });
});

describe("parkedAt", () => {
  it("is the viewpoint within half the hold of the position, else null", () => {
    // Three stops: 0, 0.5, 1. With hold 0.3 the camera is parked within 0.15 of a stop.
    expect(parkedAt(0.5, 3)).toBe(1);
    expect(parkedAt(0.5 + 0.07, 3)).toBe(1);
    expect(parkedAt(0.25, 3)).toBeNull();
    expect(parkedAt(1, 3)).toBe(2);
    expect(parkedAt(0, 0)).toBeNull();
  });
});

describe("scene.reveal", () => {
  it("has a viewpoint per section, named by its headline, and a list without a camera", () => {
    const section = {
      type: "scene.reveal",
      props: { sections: [{ heading: "Built light" }, { heading: "Sees clear" }] },
    };
    expect(viewpointsOf(section)).toEqual([
      { label: "Built light", progress: 0 },
      { label: "Sees clear", progress: 1 },
    ]);
    expect(viewpointListOf("scene.reveal")).toMatchObject({ key: "sections", camera: false });
    expect(viewpointListOf("scene.journey")).toMatchObject({ key: "milestones", camera: true });
    expect(viewpointListOf("content.hero")).toBeNull();
  });
});
