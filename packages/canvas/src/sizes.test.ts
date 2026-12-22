import { describe, expect, it } from "vitest";
import { DEFAULT_MODAL_SIZE, MODAL_SIZES, PAGE_SIZES, shapeSizes } from "./sizes";

const dims = (list: { name: string; w: number; h: number }[]) =>
  Object.fromEntries(list.map((q) => [q.name, `${q.w}×${q.h}`]));

describe("shape size templates", () => {
  it("on a 960 px page with 24 px margins: Hero is 912×384, Half 432×288, Video 768×432", () => {
    expect(dims(shapeSizes({ w: 960, h: 1200 }, false, "rect"))).toEqual({
      Hero: "912×384",
      Banner: "912×144",
      Half: "432×288",
      Card: "288×360",
      Square: "288×288",
      Video: "768×432",
      Portrait: "216×384",
    });
  });

  it("offers four sizes of sphere, and only those that fit the width", () => {
    expect(shapeSizes({ w: 960, h: 1200 }, false, "sphere").map((q) => q.name)).toEqual([
      "Small",
      "Medium",
      "Large",
      "Extra large",
    ]);
    // 480 wide leaves 432 between the margins: 576 does not fit, 384 does.
    expect(shapeSizes({ w: 480, h: 1200 }, false, "sphere").map((q) => q.name)).toEqual([
      "Small",
      "Medium",
      "Large",
    ]);
  });

  it("does not offer a size wider than the page: the wide ones shrink to it, the rest must fit", () => {
    // A phone page has 342 px between the margins, which is 336 on the grid.
    const phone = dims(shapeSizes({ w: 390, h: 844 }, false, "rect"));
    expect(phone).toMatchObject({ Hero: "336×384", Video: "336×192", Half: "144×288" });
    // A 288 px page has room for 240: the card (288 wide) and the portrait cannot be offered.
    expect(shapeSizes({ w: 288, h: 844 }, false, "rect").map((q) => q.name)).toEqual([
      "Hero",
      "Banner",
      "Video",
      "Portrait",
    ]);
    // Under 144 px nothing is a template.
    expect(shapeSizes({ w: 160, h: 844 }, false, "rect")).toEqual([]);
  });

  it("does not offer a size taller than the modal", () => {
    // A 480 by 360 modal has 336 px under its top margin: nothing 360 or 384 tall fits.
    const names = shapeSizes(DEFAULT_MODAL_SIZE, true, "rect").map((q) => q.name);
    expect(names).toEqual(["Banner", "Half", "Square", "Video"]);
    // On a page of the same width the tall ones are offered.
    expect(shapeSizes({ w: 480, h: 360 }, false, "rect").map((q) => q.name)).toContain("Hero");
    expect(shapeSizes({ w: 480, h: 360 }, true, "sphere").map((q) => q.name)).toEqual([
      "Small",
      "Medium",
    ]);
  });
});

describe("page and modal size templates", () => {
  it("are the design's lists", () => {
    expect(PAGE_SIZES.map((q) => `${q.name} ${q.w}×${q.h}`)).toEqual([
      "Desktop 1440×1024",
      "Laptop 1280×832",
      "Tablet 744×1133",
      "Phone 390×844",
    ]);
    expect(MODAL_SIZES.map((q) => `${q.name} ${q.w}×${q.h}`)).toEqual([
      "Message 384×240",
      "Form 480×528",
      "Showcase 768×528",
      "Tall 360×648",
    ]);
  });
});
