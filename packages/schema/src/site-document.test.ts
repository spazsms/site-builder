import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SiteDocumentSchema, siteDocumentJsonSchema, type SiteDocument } from "./index";
import { MAX_PROP_TEXT } from "./site-document";
import { UNSAFE_LINKS, withHostileLinks, withHostileText, withHugeText } from "../testing/hostile";

const TEMPLATES_DIR = join(import.meta.dirname, "../../../templates");

function loadDemo(): SiteDocument {
  return SiteDocumentSchema.parse(
    JSON.parse(readFileSync(join(TEMPLATES_DIR, "demo.json"), "utf8")),
  );
}

describe("SiteDocumentSchema", () => {
  it.each(
    readdirSync(TEMPLATES_DIR).filter((f) => f.endsWith(".json") && !f.endsWith(".meta.json")),
  )("accepts templates/%s", (file) => {
    const doc: unknown = JSON.parse(readFileSync(join(TEMPLATES_DIR, file), "utf8"));
    expect(SiteDocumentSchema.safeParse(doc).error).toBeUndefined();
  });

  it("rejects javascript: and protocol-relative asset URLs", () => {
    for (const url of ["javascript:alert(1)", "//evil.example/x.glb", "data:text/html,x"]) {
      const doc = loadDemo();
      doc.assets.ast_kestrel!.url = url;
      expect(SiteDocumentSchema.safeParse(doc).success).toBe(false);
    }
  });

  it("rejects duplicate page paths and section ids", () => {
    const doc = loadDemo();
    doc.pages[1]!.path = "/";
    doc.pages[1]!.sections.push({ id: "nav", type: "content.nav", props: {} });
    const messages = SiteDocumentSchema.safeParse(doc).error?.issues.map((i) => i.message);
    expect(messages).toEqual(["Duplicate page path /", "Duplicate section id nav"]);
  });

  it("rejects a bad theme colour", () => {
    const doc = loadDemo();
    doc.theme.colors.accent = "red";
    expect(SiteDocumentSchema.safeParse(doc).success).toBe(false);
  });

  it("exports a JSON Schema", () => {
    const schema = siteDocumentJsonSchema();
    expect(schema.type).toBe("object");
    expect(schema.required).toEqual(expect.arrayContaining(["schemaVersion", "pages", "assets"]));
  });

  describe("hostile content", () => {
    const issues = (doc: unknown) =>
      SiteDocumentSchema.safeParse(doc).error?.issues.map(
        (i) => `${i.path.join(".")}: ${i.message}`,
      );

    it("refuses every unsafe link, whatever its scheme, case or leading space", () => {
      for (const link of UNSAFE_LINKS) {
        const doc = loadDemo();
        doc.pages[0]!.sections.find((s) => s.type === "content.nav")!.props = {
          brand: "x",
          links: [{ label: "x", href: link }],
        };
        expect(issues(doc), link).toEqual([
          "pages.0.sections.0.props.links.0.href: Unsafe link address",
        ]);
      }
    });

    it("refuses a document whose every link is unsafe, and names each one", () => {
      const hrefs = JSON.stringify(loadDemo()).match(/"href"/g)!.length;
      expect(issues(withHostileLinks(loadDemo()))).toHaveLength(hrefs);
    });

    it("accepts http, https, mailto, tel and paths", () => {
      for (const link of [
        "https://example.com/a?b=c",
        "http://example.com",
        "mailto:hi@example.com",
        "tel:+15551234",
        "/",
        "/specs",
      ]) {
        const doc = loadDemo();
        doc.pages[0]!.sections[0]!.props = { brand: "x", links: [{ label: "x", href: link }] };
        expect(issues(doc), link).toBeUndefined();
      }
    });

    it("refuses a link or a text longer than the limit", () => {
      const doc = loadDemo();
      doc.pages[0]!.sections[0]!.props = {
        brand: "x",
        links: [{ label: "x", href: `https://example.com/${"a".repeat(2100)}` }],
      };
      expect(issues(doc)).toEqual(["pages.0.sections.0.props.links.0.href: Unsafe link address"]);
      expect(issues(withHugeText(loadDemo(), MAX_PROP_TEXT + 1))).toEqual([
        expect.stringMatching(/\.heading: Text is too long$/),
      ]);
    });

    it("refuses a huge text outside a block's props too", () => {
      const doc = loadDemo();
      doc.site.name = "x".repeat(MAX_PROP_TEXT + 1);
      expect(issues(doc)).toEqual(["site.name: Text is too long"]);
    });

    it("keeps markup in text as text: such a document is valid", () => {
      expect(issues(withHostileText(loadDemo()))).toBeUndefined();
    });
  });
});
