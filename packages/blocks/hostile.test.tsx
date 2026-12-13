import { createRegistry, SiteRenderer } from "@site-builder/renderer";
import { migrate } from "@site-builder/schema";
import { withHostileLinks, withHostileText } from "@site-builder/schema/testing/hostile";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import demo from "../../templates/demo.json";
import { blocks } from "./index";

const registry = createRegistry(blocks);

/** The markup of every page of a document, one string. */
function renderAll(doc: ReturnType<typeof migrate>) {
  return doc.pages
    .map((page) => renderToStaticMarkup(<SiteRenderer doc={doc} page={page} registry={registry} />))
    .join("\n");
}

const sectionCount = (doc: ReturnType<typeof migrate>) =>
  doc.pages.reduce((total, page) => total + page.sections.length, 0);

describe("hostile content", () => {
  it("shows markup in every text prop as inert text, in every block", () => {
    const doc = migrate(withHostileText(demo));
    const html = renderAll(doc);
    // Every section drew (a block that failed its props would draw an error instead).
    expect(html.match(/data-section-id=/g)).toHaveLength(sectionCount(doc));
    // The payload is on the page, escaped.
    expect(html).toContain("&lt;script&gt;__p=1&lt;/script&gt;");
    expect(html).toContain("&lt;img onerror=__p=1&gt;");
    // And nothing in it is markup.
    expect(html).not.toMatch(/<script[^>]*>[^<]*__p=/);
    expect(html).not.toMatch(/<(img|svg|i)\b[^>]*\bon\w+=/i);
  });

  it("draws no link for an unsafe address that reaches the renderer", () => {
    // A save refuses such a document; this is what is left if one is stored by other means.
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const doc = withHostileLinks(migrate(demo));
    const html = renderAll(doc);
    spy.mockRestore();
    expect(html).not.toMatch(/href="\s*(javascript|data|vbscript):/i);
    expect(html).not.toMatch(/href="\/\/evil/);
    expect(html).not.toContain("alert(1)");
  });
});
