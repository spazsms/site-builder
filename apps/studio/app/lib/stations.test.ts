import type { SiteDocument } from "@site-builder/schema";
import { viewpointListOf } from "@site-builder/blocks";
import { describe, expect, it } from "vitest";
import blank from "../../../../templates/blank.json";
import {
  addStation,
  DEFAULT_CAMERA,
  moveStation,
  recaptureStation,
  removeStation,
  setStation,
} from "./stations";

const make = () => {
  const doc = structuredClone(blank) as unknown as SiteDocument;
  doc.pages[0]!.sections.push(
    { id: "orbit", type: "scene.orbit", props: {} },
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
