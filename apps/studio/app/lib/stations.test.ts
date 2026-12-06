import type { SiteDocument } from "@site-builder/schema";
import { viewpointListOf } from "@site-builder/blocks";
import { describe, expect, it } from "vitest";
import blank from "../../../../templates/blank.json";
import {
  addMilestone,
  addRevealSection,
  addRoutePoint,
  addStation,
  DEFAULT_CAMERA,
  moveStation,
  recaptureMilestone,
  recaptureStation,
  removeStation,
  setStation,
} from "./stations";

const make = () => {
  const doc = structuredClone(blank) as unknown as SiteDocument;
  doc.pages[0]!.sections.push(
    { id: "orbit", type: "scene.orbit", props: {} },
    { id: "journey", type: "scene.journey", props: {} },
    { id: "reveal", type: "scene.reveal", props: {} },
    { id: "hero", type: "content.hero", props: {} },
  );
  return doc;
};
const page = "home";
const station = viewpointListOf("scene.orbit")!.schema;
const stations = (doc: SiteDocument) =>
  doc.pages[0]!.sections.find((s) => s.id === "orbit")!.props["stations"] as Record<
    string,
    unknown
  >[];

describe("station edits", () => {
  it("adds viewpoints at the captured camera, alternating the card side, each valid", () => {
    const doc = make();
    const a = {
      az: 12,
      polar: 96,
      radius: 5.4,
      target: [0, -0.2, 0.4] as [number, number, number],
    };
    expect(addStation(doc, page, "orbit", a)).toBe(0);
    expect(addStation(doc, page, "orbit", DEFAULT_CAMERA)).toBe(1);
    expect(addStation(doc, page, "orbit", a)).toBe(2);
    expect(stations(doc).map((s) => [s["label"], s["side"]])).toEqual([
      ["Viewpoint 1", "left"],
      ["Viewpoint 2", "right"],
      ["Viewpoint 3", "left"],
    ]);
    expect(stations(doc)[0]).toMatchObject(a);
    for (const entry of stations(doc)) expect(station.safeParse(entry).success).toBe(true);
  });

  it("does nothing for a section that is not a scene.orbit", () => {
    const doc = make();
    expect(addStation(doc, page, "hero", DEFAULT_CAMERA)).toBeNull();
    expect(addStation(doc, page, "missing", DEFAULT_CAMERA)).toBeNull();
    expect(doc.pages[0]!.sections.find((s) => s.id === "hero")!.props).toEqual({});
  });

  it("recaptures only the camera, and moves, replaces and removes", () => {
    const doc = make();
    for (let i = 0; i < 3; i++) addStation(doc, page, "orbit", DEFAULT_CAMERA);
    stations(doc)[1]!["heading"] = "Under the nose";
    recaptureStation(doc, page, "orbit", 1, { az: 70, polar: 40, radius: 7, target: [1, 2, 3] });
    expect(stations(doc)[1]).toMatchObject({
      az: 70,
      target: [1, 2, 3],
      heading: "Under the nose",
      label: "Viewpoint 2",
    });
    moveStation(doc, page, "orbit", 1, 0);
    expect(stations(doc).map((s) => s["label"])).toEqual([
      "Viewpoint 2",
      "Viewpoint 1",
      "Viewpoint 3",
    ]);
    moveStation(doc, page, "orbit", 0, 5);
    setStation(doc, page, "orbit", 2, { ...stations(doc)[2]!, label: "End" });
    removeStation(doc, page, "orbit", 0);
    expect(stations(doc).map((s) => s["label"])).toEqual(["Viewpoint 1", "End"]);
  });
});

describe("journey edits", () => {
  const journey = (doc: SiteDocument) => doc.pages[0]!.sections.find((s) => s.id === "journey")!;
  const milestones = (doc: SiteDocument) =>
    journey(doc).props["milestones"] as Record<string, unknown>[];
  const ats = (doc: SiteDocument) => milestones(doc).map((m) => m["at"]);
  const schema = viewpointListOf("scene.journey")!.schema;

  it("makes a valid two-point route from the first point, then appends the camera's position", () => {
    const doc = make();
    expect(addRoutePoint(doc, page, "journey", [1.234, 2, -3])).toBeNull();
    expect(journey(doc).props["route"]).toEqual([
      [1.2, 2, -3],
      [1.2, 2, -13],
    ]);
    expect(addRoutePoint(doc, page, "journey", [500, 0, 0])).toBeNull();
    expect((journey(doc).props["route"] as unknown[]).at(-1)).toEqual([100, 0, 0]);
    expect(addRoutePoint(doc, page, "journey", null)).toBeNull();
    for (let i = 0; i < 20; i++) addRoutePoint(doc, page, "journey", [0, 0, 0]);
    expect((journey(doc).props["route"] as unknown[]).length).toBe(16);
    expect(addRoutePoint(doc, page, "journey", [0, 0, 0])).toMatchObject({ error: /at most 16/ });
    expect(addRoutePoint(doc, page, "orbit", [0, 0, 0])).toMatchObject({
      error: expect.any(String) as string,
    });
  });

  it("adds milestones in order along the route; one the object has not reached goes halfway to the end", () => {
    const doc = make();
    expect(addMilestone(doc, page, "journey", null)).toEqual({ index: 0 });
    expect(addMilestone(doc, page, "journey", 0.35)).toEqual({ index: 1 });
    // The object is not past the last milestone (a one-milestone route pins it at 0): go halfway on.
    expect(addMilestone(doc, page, "journey", 0.2)).toEqual({ index: 2 });
    expect(ats(doc)).toEqual([0, 0.35, 0.675]);
    expect(addMilestone(doc, page, "journey", 1)).toEqual({ index: 3 });
    expect(addMilestone(doc, page, "journey", 1)).toMatchObject({ error: /end of the route/ });
    expect(ats(doc)).toEqual([0, 0.35, 0.675, 1]);
    for (const m of milestones(doc)) expect(schema.safeParse(m).success).toBe(true);
    expect(milestones(doc).map((m) => m["side"])).toEqual(["left", "right", "left", "right"]);
  });

  it("adds a second milestone to a route that has one, with the preview stuck at the start", () => {
    const doc = make();
    addMilestone(doc, page, "journey", null);
    expect(addMilestone(doc, page, "journey", 0)).toEqual({ index: 1 });
    expect(ats(doc)).toEqual([0, 0.5]);
  });

  it("recaptures a milestone only between its neighbours, and keeps edits inside that range", () => {
    const doc = make();
    for (const u of [0, 0.4, 0.8]) addMilestone(doc, page, "journey", u);
    expect(recaptureMilestone(doc, page, "journey", 1, 0.55)).toBeNull();
    expect(ats(doc)).toEqual([0, 0.55, 0.8]);
    expect(recaptureMilestone(doc, page, "journey", 1, 0.9)).toMatchObject({ error: /between/ });
    expect(ats(doc)).toEqual([0, 0.55, 0.8]);
    setStation(doc, page, "journey", 1, { ...milestones(doc)[1]!, at: 0.95 });
    expect(milestones(doc)[1]!["at"]).toBeCloseTo(0.799);
    setStation(doc, page, "journey", 1, { ...milestones(doc)[1]!, at: 0 });
    expect(milestones(doc)[1]!["at"]).toBeCloseTo(0.001);
  });

  it("moving a milestone keeps the positions on the route in order", () => {
    const doc = make();
    for (const u of [0, 0.4, 0.8]) addMilestone(doc, page, "journey", u);
    milestones(doc).forEach((m, i) => (m["label"] = `M${i}`));
    moveStation(doc, page, "journey", 0, 2);
    expect(milestones(doc).map((m) => m["label"])).toEqual(["M1", "M2", "M0"]);
    expect(ats(doc)).toEqual([0, 0.4, 0.8]);
  });
});

describe("reveal edits", () => {
  it("adds sections a third of a turn apart, up to six", () => {
    const doc = make();
    for (let i = 0; i < 8; i++) addRevealSection(doc, page, "reveal");
    const sections = doc.pages[0]!.sections.find((s) => s.id === "reveal")!.props[
      "sections"
    ] as Record<string, unknown>[];
    expect(sections.map((s) => s["turn"])).toEqual([0, 120, 240, 360, 480, 600]);
    for (const entry of sections) {
      expect(viewpointListOf("scene.reveal")!.schema.safeParse(entry).success).toBe(true);
    }
    expect(addRevealSection(doc, page, "orbit")).toBeNull();
  });
});
