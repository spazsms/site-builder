import { blocks } from "@site-builder/blocks";
import { SiteDocumentSchema, type SiteDocument } from "@site-builder/schema";
import { describe, expect, it } from "vitest";
import demo from "../../../../templates/demo.json";
import {
  blockChoices,
  createSection,
  duplicateSection,
  insertSection,
  moveSection,
  removeSection,
} from "./sections";

const fresh = () => structuredClone(demo) as unknown as SiteDocument;

describe("createSection", () => {
  it("lists every registered block with a display name", () => {
    expect(blockChoices.map((c) => c.type).sort()).toEqual(blocks.map((b) => b.type).sort());
    for (const choice of blockChoices) expect(choice.label).not.toBe(choice.type);
  });

  it.each(blocks.map((block) => block.type))("%s gets valid default props", (type) => {
    const section = createSection(type)!;
    expect(section.type).toBe(type);
    expect(blocks.find((b) => b.type === type)!.schema.safeParse(section.props).success).toBe(true);
  });

  it("returns null for an unregistered type", () => {
    expect(createSection("form.contact")).toBeNull();
  });

  it("makes ids that are unique and within the schema's limit", () => {
    const ids = new Set(
      blocks.map((b) => createSection(b.type)!.id).concat(createSection("scene.orbit")!.id),
    );
    expect(ids.size).toBe(blocks.length + 1);
    for (const id of ids) expect(id.length).toBeLessThanOrEqual(100);
  });
});

describe("insertSection", () => {
  it("inserts after the given section and the document stays valid", () => {
    const doc = fresh();
    const page = doc.pages[0]!;
    const after = page.sections[2]!.id;
    const added = createSection("scene.orbit")!;
    insertSection(doc, page.id, added, after);
    expect(page.sections[3]).toBe(added);
    expect(SiteDocumentSchema.safeParse(doc).success).toBe(true);
  });

  it("appends when nothing is selected or the selection is gone", () => {
    const doc = fresh();
    const page = doc.pages[0]!;
    const first = createSection("content.cta")!;
    const second = createSection("content.faq")!;
    insertSection(doc, page.id, first, null);
    insertSection(doc, page.id, second, "gone");
    expect(page.sections.slice(-2)).toEqual([first, second]);
  });
});

describe("moveSection, duplicateSection, removeSection", () => {
  const ids = (doc: SiteDocument) => doc.pages[0]!.sections.map((s) => s.id);

  it("moves a section to an index and ignores a bad one", () => {
    const doc = fresh();
    const before = ids(doc);
    moveSection(doc, doc.pages[0]!.id, 0, 2);
    expect(ids(doc)).toEqual([before[1], before[2], before[0], ...before.slice(3)]);
    moveSection(doc, doc.pages[0]!.id, 2, 0);
    expect(ids(doc)).toEqual(before);
    moveSection(doc, doc.pages[0]!.id, 0, before.length);
    moveSection(doc, doc.pages[0]!.id, -1, 0);
    expect(ids(doc)).toEqual(before);
  });

  it("duplicates after the original with an independent copy of the props", () => {
    const doc = fresh();
    const page = doc.pages[0]!;
    const original = page.sections[4]!;
    duplicateSection(doc, page.id, original.id, "copy-1");
    const copy = page.sections[5]!;
    expect(copy).toMatchObject({ id: "copy-1", type: original.type });
    expect(copy.props).toEqual(original.props);
    expect(copy.props).not.toBe(original.props);
    (copy.props["hold"] as number) = 0.9;
    expect(original.props["hold"]).not.toBe(0.9);
    expect(SiteDocumentSchema.safeParse(doc).success).toBe(true);
  });

  it("removes a section", () => {
    const doc = fresh();
    const page = doc.pages[0]!;
    const gone = page.sections[1]!.id;
    removeSection(doc, page.id, gone);
    expect(ids(doc)).not.toContain(gone);
    expect(ids(doc)).toHaveLength(14);
  });
});
