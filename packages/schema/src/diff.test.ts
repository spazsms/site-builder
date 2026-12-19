import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { canvasSite, shape, textItem } from "../testing/canvas";
import { diffSites, SiteDocumentSchema, type SiteDocument } from "./index";

const demo = SiteDocumentSchema.parse(
  JSON.parse(readFileSync(join(import.meta.dirname, "../../../templates/demo.json"), "utf8")),
);
const copy = (): SiteDocument => structuredClone(demo);
const home = (doc: SiteDocument) => doc.pages[0]!;

describe("diffSites", () => {
  it("finds nothing when the documents are equal, whatever the key order", () => {
    const reordered = JSON.parse(
      JSON.stringify(demo, (_key, value: unknown) =>
        value && typeof value === "object" && !Array.isArray(value)
          ? Object.fromEntries(Object.entries(value).reverse())
          : value,
      ),
    ) as SiteDocument;
    const diff = diffSites(demo, reordered);
    expect(diff.empty).toBe(true);
    expect(diff).toMatchObject({ site: false, theme: false });
  });

  it("counts everything as added on a first publish", () => {
    const diff = diffSites(null, demo);
    expect(diff.empty).toBe(false);
    expect(diff.site).toBe(true);
    expect(diff.theme).toBe(true);
    expect(diff.pages.added.map((p) => p.id)).toEqual(demo.pages.map((p) => p.id));
    expect(diff.assets.added).toEqual(Object.keys(demo.assets));
    expect(diff.pages.changed).toEqual([]);
  });

  it("reports pages added and removed", () => {
    const draft = copy();
    const removed = draft.pages.splice(1, 1)[0]!;
    draft.pages.push({
      id: "page_new",
      path: "/new",
      seo: { title: "New", description: "" },
      sections: [],
    });

    const diff = diffSites(demo, draft);
    expect(diff.pages.added).toEqual([{ id: "page_new", path: "/new" }]);
    expect(diff.pages.removed).toEqual([{ id: removed.id, path: removed.path }]);
    expect(diff.pages.moved).toEqual([]);
  });

  it("reports only the page that moved, not the pages it passed", () => {
    const draft = copy();
    draft.pages.unshift(draft.pages.pop()!);
    const diff = diffSites(demo, draft);
    expect(diff.empty).toBe(false);
    expect(diff.pages.moved.map((p) => p.id)).toEqual([demo.pages.at(-1)!.id]);
    expect(diff.pages.changed).toEqual([]);
  });

  it("reports a page's path and SEO", () => {
    const draft = copy();
    home(draft).seo.title = "Changed";
    draft.pages[1]!.path = "/renamed";

    const { pages, empty } = diffSites(demo, draft);
    expect(empty).toBe(false);
    expect(pages.changed).toEqual([
      expect.objectContaining({ id: home(demo).id, seo: true }),
      expect.objectContaining({ path: "/renamed", oldPath: demo.pages[1]!.path, seo: false }),
    ]);
    expect(pages.changed[0]).not.toHaveProperty("oldPath");
  });

  it("reports sections added, removed, changed and moved, matched by id", () => {
    const draft = copy();
    const sections = home(draft).sections;
    expect(sections.length).toBeGreaterThan(3);
    const last = sections.pop()!;
    // Move the first section to the end: only it moved, not every section it passed.
    sections.push(sections.shift()!);
    sections[0]!.props = { ...sections[0]!.props, heading: "Changed" };
    sections.splice(1, 0, { id: "added_1", type: "content.cta", props: {} });

    const change = diffSites(demo, draft).pages.changed[0]!;
    const ids = (refs: { id: string }[]) => refs.map((r) => r.id);
    expect(ids(change.sections.added)).toEqual(["added_1"]);
    expect(change.sections.added[0]!.type).toBe("content.cta");
    expect(ids(change.sections.removed)).toEqual([last.id]);
    expect(ids(change.sections.changed)).toEqual([sections[0]!.id]);
    expect(ids(change.sections.moved)).toEqual([home(demo).sections[0]!.id]);
    expect(change.seo).toBe(false);
  });

  it("reports a section whose type changed under the same id", () => {
    const draft = copy();
    home(draft).sections[0]!.type = "content.faq";
    const change = diffSites(demo, draft).pages.changed[0]!;
    expect(change.sections.changed.map((s) => s.id)).toEqual([home(demo).sections[0]!.id]);
  });

  it("reports the theme and site name", () => {
    const draft = copy();
    draft.theme.colors.accent = "#000000";
    draft.site.name = "Renamed";
    expect(diffSites(demo, draft)).toMatchObject({ empty: false, theme: true, site: true });
  });

  it("reports assets added, removed and changed", () => {
    const draft = copy();
    const [firstId, secondId] = Object.keys(draft.assets);
    expect(secondId).toBeDefined();
    delete draft.assets[firstId!];
    draft.assets[secondId!] = { ...draft.assets[secondId!]!, bytes: 1 };
    draft.assets.asset_new = { kind: "image", url: "/new.png", bytes: 10, originalBytes: 10 };

    expect(diffSites(demo, draft).assets).toEqual({
      added: ["asset_new"],
      removed: [firstId],
      changed: [secondId],
    });
  });
});

describe("diffSites on canvas pages", () => {
  const compare = (change: (doc: SiteDocument) => void) => {
    const draft = canvasSite();
    change(draft);
    return diffSites(canvasSite(), draft);
  };
  const shapes = (doc: SiteDocument) => home(doc).canvas!.shapes;
  const none = { added: [], removed: [], changed: [], moved: [] };
  const headline = { id: "headline", name: "headline" };

  it("reports a shape that moved as moved only", () => {
    const diff = compare((doc) => (shapes(doc)[0]!.x += 24));
    expect(diff.empty).toBe(false);
    expect(diff.pages.changed[0]).toMatchObject({
      size: false,
      shapes: { ...none, moved: [headline] },
    });
  });

  it("reports a shape brought to the front once, and not the shapes it passed", () => {
    const diff = compare((doc) => {
      const [first] = shapes(doc).splice(0, 1);
      first!.x += 24;
      shapes(doc).push(first!);
    });
    expect(diff.pages.changed[0]!.shapes).toEqual({ ...none, moved: [headline] });
  });

  it("reports shapes added, removed and changed", () => {
    const diff = compare((doc) => {
      shapes(doc)[0]!.items[0] = textItem("title", "Loud enough to find.");
      shapes(doc).splice(1, 1);
      shapes(doc).push(shape("new", []));
    });
    expect(diff.pages.changed[0]!.shapes).toEqual({
      added: [{ id: "new", name: "new" }],
      removed: [{ id: "photo", name: "photo" }],
      changed: [headline],
      moved: [],
    });
  });

  it("reports the size of a page", () => {
    const diff = compare((doc) => (home(doc).canvas!.w = 1440));
    expect(diff.pages.changed[0]).toMatchObject({ size: true, shapes: none });
  });

  it("reports modals added, removed, renamed and changed inside", () => {
    const copied = compare((doc) => {
      const copy = structuredClone(doc.modals[0]!);
      doc.modals = [{ ...copy, id: "other", name: "Other" }];
    });
    expect(copied.empty).toBe(false);
    expect(copied.modals).toEqual({
      added: [{ id: "other", name: "Other" }],
      removed: [{ id: "preorder", name: "Pre-order" }],
      changed: [],
    });
    const inside = compare((doc) => {
      doc.modals[0]!.name = "Order";
      doc.modals[0]!.frame.shapes[0]!.y += 24;
    });
    expect(inside.modals.changed).toEqual([
      {
        id: "preorder",
        name: "Order",
        oldName: "Pre-order",
        size: false,
        shapes: { ...none, moved: [{ id: "signup", name: "signup" }] },
      },
    ]);
  });

  it("finds nothing when the sites are equal", () => {
    expect(compare(() => {}).empty).toBe(true);
  });
});
