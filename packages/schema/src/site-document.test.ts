import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SiteDocumentSchema, siteDocumentJsonSchema, type SiteDocument } from "./index";

const TEMPLATES_DIR = join(import.meta.dirname, "../../../templates");

function loadDemo(): SiteDocument {
  return SiteDocumentSchema.parse(
    JSON.parse(readFileSync(join(TEMPLATES_DIR, "demo.json"), "utf8")),
  );
}

describe("SiteDocumentSchema", () => {
  it.each(readdirSync(TEMPLATES_DIR).filter((f) => f.endsWith(".json")))(
    "accepts templates/%s",
    (file) => {
      const doc: unknown = JSON.parse(readFileSync(join(TEMPLATES_DIR, file), "utf8"));
      expect(SiteDocumentSchema.safeParse(doc).error).toBeUndefined();
    },
  );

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
});
