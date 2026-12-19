import { describe, expect, it } from "vitest";
import { buttonItem, canvasSite, imageItem, shape, textItem } from "../testing/canvas";
import { UNSAFE_LINKS } from "../testing/hostile";
import { ShapeSchema, type Item, type Shape } from "./canvas";
import { SiteDocumentSchema, type SiteDocument } from "./site-document";

const issues = (doc: SiteDocument) =>
  SiteDocumentSchema.safeParse(doc).error?.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
const home = (doc: SiteDocument) => doc.pages[0]!.canvas!;
const ok = (value: unknown) => ShapeSchema.safeParse(value).success;

describe("a canvas page", () => {
  it("is accepted, with its modals", () => {
    expect(issues(canvasSite())).toBeUndefined();
    expect(SiteDocumentSchema.parse(canvasSite())).toEqual(canvasSite());
  });

  it("refuses a link that runs script", () => {
    for (const href of UNSAFE_LINKS) {
      const doc = canvasSite();
      home(doc).shapes[0]!.items[1] = buttonItem("order", { type: "link", href });
      expect(SiteDocumentSchema.safeParse(doc).success, href).toBe(false);
    }
  });

  it("accepts an action whose target is gone, so deleting a target never blocks saving", () => {
    for (const action of [
      { type: "page", pageId: "gone" },
      { type: "modal", modalId: "gone" },
      { type: "shape", shapeId: "gone" },
    ] as const) {
      const doc = canvasSite();
      home(doc).shapes[0]!.items[1] = buttonItem("order", action);
      expect(issues(doc), action.type).toBeUndefined();
    }
    const doc = canvasSite();
    doc.assets = {};
    expect(issues(doc)).toBeUndefined();
  });

  it("refuses an id used twice among shapes, items and modals, wherever they are", () => {
    const twice = (change: (doc: SiteDocument) => void) => {
      const doc = canvasSite();
      change(doc);
      return issues(doc);
    };
    expect(twice((doc) => home(doc).shapes.push(shape("photo", [])))).toEqual([
      "pages.0.canvas.shapes.4.id: Duplicate canvas id photo",
    ]);
    expect(twice((doc) => home(doc).shapes[1]!.items.push(textItem("title", "x")))).toEqual([
      "pages.0.canvas.shapes.1.items.1.id: Duplicate canvas id title",
    ]);
    expect(twice((doc) => (doc.modals[0]!.id = "headline"))).toEqual([
      "modals.0.id: Duplicate canvas id headline",
    ]);
    expect(twice((doc) => (doc.modals[0]!.frame.shapes[0]!.id = "title"))).toEqual([
      "modals.0.frame.shapes.0.id: Duplicate canvas id title",
    ]);
  });

  it("has no sections", () => {
    const doc = canvasSite();
    doc.pages[0]!.sections.push({ id: "nav", type: "content.nav", props: {} });
    expect(issues(doc)).toEqual(["pages.0.sections: A canvas page has no sections"]);
  });

  it("refuses a close action outside a modal, on any kind of item", () => {
    const close = { type: "close" } as const;
    for (const item of [
      buttonItem("order", close),
      { ...textItem("order", "x"), action: close } as Item,
      { ...imageItem("order", null), action: close } as Item,
    ]) {
      const doc = canvasSite();
      home(doc).shapes[0]!.items[1] = item;
      expect(issues(doc)).toEqual([
        "pages.0.canvas.shapes.0.items.1.action: Only an item in a modal can close it",
      ]);
    }
  });
});

describe("the limits", () => {
  const withItem = (item: object) => shape("s", [item as Item]);
  const many = <T>(count: number, make: (i: number) => T) =>
    Array.from({ length: count }, (_, i) => make(i));
  const point = (): [number, number] => [0.5, 0.5];
  const panel = (i: number) => ({
    id: `p${i}`,
    heading: "",
    text: "",
    assetId: null,
    bg: "#000000",
    fg: "#ffffff",
  });
  const track = (count: number) => ({
    ...imageItem("t", null),
    type: "track",
    panels: many(count, panel),
  });
  const sized = (size: number) => ({ ...textItem("t", "x"), size });
  const rounded = (radius: number) => ({ ...buttonItem("b", { type: "none" }), radius });

  it.each<[string, Shape, Shape]>([
    [
      "100 items",
      shape(
        "s",
        many(100, (i) => textItem(`t${i}`, "x")),
      ),
      shape(
        "s",
        many(101, (i) => textItem(`t${i}`, "x")),
      ),
    ],
    [
      "200 points",
      shape("s", [], { points: many(200, point) }),
      shape("s", [], { points: many(201, point) }),
    ],
    [
      "points from 0 to 1",
      shape("s", [], { points: [[0, 1]] }),
      shape("s", [], { points: [[0, 1.1]] }),
    ],
    ["20 panels", withItem(track(20)), withItem(track(21))],
    ["text of 8 px", withItem(sized(8)), withItem(sized(7))],
    ["text of 200 px", withItem(sized(200)), withItem(sized(201))],
    ["corners of 28 px", withItem(rounded(28)), withItem(rounded(29))],
    ["corners of 0 px", withItem(rounded(0)), withItem(rounded(-1))],
    ["20 000 px to the right", shape("s", [], { x: 20_000 }), shape("s", [], { x: 20_001 })],
    ["20 000 px up", shape("s", [], { y: -20_000 }), shape("s", [], { y: -20_001 })],
    ["a size above 0", shape("s", [], { w: 1 }), shape("s", [], { w: 0 })],
    [
      "10 000 characters",
      withItem(textItem("t", "x".repeat(10_000))),
      withItem(textItem("t", "x".repeat(10_001))),
    ],
  ])("%s", (_, inside, outside) => {
    expect(ok(inside)).toBe(true);
    expect(ok(outside)).toBe(false);
  });

  it("200 shapes in a frame", () => {
    const doc = canvasSite();
    home(doc).shapes = many(200, (i) => shape(`s${i}`, []));
    expect(issues(doc)).toBeUndefined();
    home(doc).shapes.push(shape("one_more", []));
    expect(SiteDocumentSchema.safeParse(doc).success).toBe(false);
  });

  it("a fill is a hex colour, match or null", () => {
    expect(ok(shape("s", [], { fill: "match" }))).toBe(true);
    expect(ok(shape("s", [], { fill: "#C6CEDB" }))).toBe(true);
    expect(ok(shape("s", [], { fill: "url(https://evil.example)" }))).toBe(false);
  });

  it("a text uses one of the fonts that the site serves", () => {
    expect(ok(withItem({ ...textItem("t", "x"), font: null }))).toBe(true);
    expect(ok(withItem({ ...textItem("t", "x"), font: "Comic Sans" }))).toBe(false);
  });
});

it("an id is also a form id and an address on the page, so it holds no spaces or quotes", () => {
  for (const id of ["a b", 'a"b', "a/b", ""]) expect(ok(shape(id, [])), id).toBe(false);
});
