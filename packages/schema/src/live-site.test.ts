import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { canvasSite, imageItem, shape, textItem } from "../testing/canvas";
import { liveSite, migrate, SiteDocumentSchema, type Shape, type SiteDocument } from "./index";

const TEMPLATES_DIR = join(import.meta.dirname, "../../../templates");
const secret = [textItem("secret", "SECRET-DRAFT")];
const pageShapes = (doc: SiteDocument) => doc.pages[0]!.canvas!.shapes.map((s) => s.id);
const modalShapes = (doc: SiteDocument) => doc.modals[0]!.frame.shapes.map((s) => s.id);

describe("liveSite", () => {
  it.each(
    readdirSync(TEMPLATES_DIR).filter((f) => f.endsWith(".json") && !f.endsWith(".meta.json")),
  )("gives back templates/%s unchanged", (file) => {
    const doc = migrate(JSON.parse(readFileSync(join(TEMPLATES_DIR, file), "utf8")));
    expect(liveSite(doc)).toEqual(doc);
  });

  it("gives back a canvas site without drafts unchanged, and still valid", () => {
    expect(liveSite(canvasSite())).toEqual(canvasSite());
    expect(SiteDocumentSchema.safeParse(liveSite(canvasSite())).success).toBe(true);
  });

  // The frame is 960 x 1200 and the shape 480 x 384.
  it.each<[string, Partial<Shape>, boolean]>([
    ["half on the page", { x: 720 }, true],
    ["one pixel on the page", { x: 959 }, true],
    ["right of the page", { x: 960 }, false],
    ["left of the page", { x: -480 }, false],
    ["one pixel in from the left", { x: -479 }, true],
    ["above the page", { y: -384 }, false],
    ["below the last shape: the page grows with it", { y: 5000 }, true],
    ["floating, off the page", { x: 2000, pinned: false }, false],
  ])("a shape %s", (_, place, stays) => {
    const doc = canvasSite();
    doc.pages[0]!.canvas!.shapes.push(shape("draft", secret, place));
    const live = liveSite(doc);
    expect(pageShapes(live).includes("draft")).toBe(stays);
    expect(JSON.stringify(live).includes("SECRET-DRAFT")).toBe(stays);
  });

  it("drops a shape below a modal, which has a fixed height", () => {
    const doc = canvasSite();
    doc.modals[0]!.frame.shapes.push(
      shape("below", secret, { y: 336 }),
      shape("edge", [textItem("edge_text", "x")], { y: 335 }),
    );
    expect(modalShapes(liveSite(doc))).toEqual(["signup", "edge"]);
  });

  it("drops empty media, then the shapes left with nothing in them", () => {
    const doc = canvasSite();
    const [headline] = doc.pages[0]!.canvas!.shapes;
    headline!.items.push(imageItem("no_file", null), imageItem("deleted_file", "ast_gone"));
    doc.pages[0]!.canvas!.shapes.push(
      shape("only_empty", [imageItem("no_file_2", null)]),
      shape("no_items", [], { fill: "#2747C7" }),
    );
    expect(liveSite(doc)).toEqual(canvasSite());
  });

  it("drops the assets of drafts, and those left behind when their last use was deleted", () => {
    const doc = canvasSite();
    const asset = doc.assets.ast_photo!;
    Object.assign(doc.assets, { ast_draft: asset, ast_still: asset, ast_deleted: asset });
    doc.pages[0]!.canvas!.shapes.push(
      shape("draft", [imageItem("a", "ast_draft"), imageItem("b", "ast_photo")], { x: 2000 }),
      shape("no_model", [
        {
          ...imageItem("c", null),
          type: "object",
          posterId: "ast_still",
          label: "",
          mode: "turn",
        } as Shape["items"][number],
      ]),
    );
    expect(Object.keys(liveSite(doc).assets)).toEqual([
      "ast_photo",
      "ast_speaker",
      "ast_poster",
      "ast_panel",
    ]);
  });

  it("keeps an asset of a draft that a section on another page uses", () => {
    const doc = canvasSite();
    doc.assets.ast_draft = doc.assets.ast_photo!;
    doc.pages[0]!.canvas!.shapes.push(shape("draft", [imageItem("a", "ast_draft")], { x: 2000 }));
    doc.pages.push({
      id: "old",
      path: "/old",
      seo: { title: "Old", description: "" },
      sections: [
        { id: "p", type: "hero.parallax", props: { layers: [{ assetId: "ast_draft", depth: 0 }] } },
      ],
    });
    expect(liveSite(doc).assets).toHaveProperty("ast_draft");
  });

  it("does not change the document it is given", () => {
    const doc = canvasSite();
    doc.pages[0]!.canvas!.shapes.push(shape("draft", secret, { x: 2000 }));
    const before = structuredClone(doc);
    liveSite(doc);
    expect(doc).toEqual(before);
  });
});
