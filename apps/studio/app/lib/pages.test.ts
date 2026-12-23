import { SiteDocumentSchema, type SiteDocument } from "@site-builder/schema";
import { describe, expect, it } from "vitest";
import demo from "../../../../templates/demo.json";
import { nameError, pathError, removePage, updatePage } from "./pages";

const fresh = () => structuredClone(demo) as unknown as SiteDocument;

describe("pathError", () => {
  const doc = fresh();
  it("accepts a new valid path", () => {
    expect(pathError(doc, "/pricing")).toBeNull();
    expect(pathError(doc, "/docs/intro")).toBeNull();
  });
  it("refuses malformed paths", () => {
    for (const bad of ["", "specs", "/Specs", "/a b", "//x", "/x/", "/x?y=1"]) {
      expect(pathError(doc, bad), bad).not.toBeNull();
    }
  });
  it("refuses a path another page uses, but not the page's own", () => {
    expect(pathError(doc, "/specs")).toMatch(/already/);
    expect(pathError(doc, "/specs", "specs")).toBeNull();
  });
});

describe("nameError", () => {
  it("wants 1 to 70 characters", () => {
    expect(nameError("")).not.toBeNull();
    expect(nameError("x".repeat(71))).not.toBeNull();
    expect(nameError("Pricing")).toBeNull();
  });
});

describe("page edits", () => {
  it("updates and removes a page and the document stays valid", () => {
    const doc = fresh();
    updatePage(doc, "specs", { name: "Plans", path: "/plans" });
    expect(doc.pages.find((p) => p.id === "specs")).toMatchObject({
      path: "/plans",
      seo: { title: "Plans" },
    });
    expect(SiteDocumentSchema.safeParse(doc).success).toBe(true);
    removePage(doc, "specs");
    expect(doc.pages).toHaveLength(2);
  });
  it("keeps the last page", () => {
    const doc = fresh();
    doc.pages = [doc.pages[0]!];
    removePage(doc, doc.pages[0]!.id);
    expect(doc.pages).toHaveLength(1);
  });
});
