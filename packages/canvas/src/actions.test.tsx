import {
  buttonItem,
  canvasSite,
  imageItem,
  shape,
  textItem,
} from "@site-builder/schema/testing/canvas";
import type { Action, Item, SiteDocument } from "@site-builder/schema";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CanvasSite } from "./CanvasSite";
import { FrameView } from "./FrameView";
import { canvasFonts } from "./fonts";

const base = canvasSite();
const withShapes = (...shapes: ReturnType<typeof shape>[]): SiteDocument => ({
  ...base,
  // No modals: their own buttons are not what these tests look at.
  modals: [],
  pages: [
    {
      ...base.pages[0]!,
      canvas: { w: 960, h: 1200, shapes },
    },
  ],
});
const page = (doc: SiteDocument) =>
  renderToStaticMarkup(<CanvasSite doc={doc} page={doc.pages[0]!} />);
const button = (action: Action) => buttonItem("go", action);
/** An item with another action or field: the union does not let a spread change them. */
const set = (item: Item, change: Record<string, unknown>) => ({ ...item, ...change });
const count = (html: string, pattern: RegExp) => html.match(pattern)?.length ?? 0;

describe("headings", () => {
  const title = (id: string, text: string, y: number): Item => ({
    ...textItem(id, text),
    y,
  });

  it("makes the first title in reading order the h1 and every later one an h2", () => {
    // Listed last, but the highest on the page: it is read first.
    const doc = withShapes(
      shape("low", [title("b", "SECOND", 300)]),
      shape("high", [title("a", "FIRST", 0)], { x: 600, y: 0 }),
    );
    const html = page(doc);
    expect(count(html, /<h1[ >]/g)).toBe(1);
    expect(html).toMatch(/<h1[^>]*><[^>]*>?FIRST|<h1[^>]*>FIRST/);
    expect(html).toMatch(/<h2[^>]*>SECOND/);
  });

  it("has one h1 when no title has text: the page's own title, for screen readers", () => {
    const html = page(withShapes(shape("s", [title("a", "  ", 0)])));
    expect(count(html, /<h1[ >]/g)).toBe(1);
    expect(html).toContain('<h1 class="cv-sr-only">Mote</h1>');
  });

  it("gives a modal's titles level 2 only", () => {
    const doc = withShapes(shape("s", [title("a", "TITLE", 0)]));
    const html = renderToStaticMarkup(<FrameView doc={doc} frame={doc.pages[0]!.canvas!} modal />);
    expect(html).not.toContain("<h1");
    expect(html).toMatch(/<h2[^>]*>TITLE/);
  });
});

describe("actions", () => {
  it("draws page, link and shape actions as real links", () => {
    const doc = withShapes(
      shape("target", [textItem("t", "Target")], { y: 500 }),
      shape("links", [
        { ...button({ type: "page", pageId: "home" }), id: "b1" },
        { ...button({ type: "link", href: "https://example.com/x" }), id: "b2" },
        { ...button({ type: "shape", shapeId: "target" }), id: "b3" },
      ]),
    );
    const html = page(doc);
    expect(html).toMatch(/<a [^>]*href="\/"[^>]*>Pre-order Mote/);
    expect(html).toMatch(/<a [^>]*href="https:\/\/example.com\/x"/);
    expect(html).toMatch(/<a [^>]*href="#shape-target"/);
    expect(html).toContain('id="shape-target"');
    expect(html).not.toContain("<button");
  });

  it("makes no link of an address that is not safe, even if one reaches the renderer", () => {
    const doc = withShapes(
      shape("s", [
        // The schema refuses these; the renderer must not depend on that.
        set(textItem("t", "Click"), { action: { type: "link", href: "javascript:alert(1)" } }),
        { ...button({ type: "link", href: "data:text/html,<script>1</script>" }), id: "b" },
        set(imageItem("i", "ast_photo"), { action: { type: "link", href: "//evil.example" } }),
      ]),
    );
    const html = page(doc);
    expect(html).not.toContain("javascript:");
    expect(html).not.toContain("data:text");
    expect(html).not.toContain("evil.example");
    expect(html).not.toContain("<a ");
  });

  it("shows a button whose target is gone, or that has none, disabled", () => {
    const doc = withShapes(
      shape("s", [
        set(button({ type: "modal", modalId: "gone" }), { id: "b1" }),
        { ...button({ type: "page", pageId: "gone" }), id: "b2" },
        { ...button({ type: "shape", shapeId: "gone" }), id: "b3" },
        { ...button({ type: "none" }), id: "b4" },
      ]),
    );
    const html = page(doc);
    expect(count(html, /<button [^>]*disabled/g)).toBe(4);
    expect(html).not.toContain("<a ");
  });

  it("keeps a button that opens a modal that exists, for the script to wire", () => {
    const doc = {
      ...withShapes(shape("s", [button({ type: "modal", modalId: "preorder" })])),
      modals: base.modals,
    };
    const html = page(doc);
    expect(html).toMatch(/<button [^>]*data-action="modal"[^>]*data-target="preorder"/);
    expect(html).not.toMatch(/<button [^>]*disabled/);
  });

  it("leaves text and an image plain when their target is gone", () => {
    const doc = withShapes(
      shape("s", [
        set(textItem("t", "Plain"), { action: { type: "page", pageId: "gone" } }),
        set(imageItem("i", "ast_photo"), { action: { type: "page", pageId: "gone" } }),
      ]),
    );
    const html = page(doc);
    expect(html).not.toContain("<a ");
    expect(html).toContain("<img");
  });
});

describe("images", () => {
  it("draws nothing for an image with no file", () => {
    const html = page(withShapes(shape("s", [imageItem("i", null), textItem("t", "Hello")])));
    expect(html).not.toContain("<img");
  });

  it("keeps the alt text, and leaves a decorative image with an empty one", () => {
    const doc = withShapes(shape("s", [set(imageItem("i", "ast_photo"), { alt: "A speaker" })]));
    expect(page(doc)).toContain('alt="A speaker"');
    expect(page(withShapes(shape("s", [imageItem("i", "ast_photo")])))).toContain('alt=""');
  });
});

describe("canvasFonts", () => {
  it("lists the fonts a page draws with, and no others", () => {
    const doc = withShapes(
      shape("s", [
        { ...textItem("a", "x"), font: "Caveat" } as Item,
        { ...textItem("b", "y"), font: null, role: "body" } as Item,
      ]),
    );
    expect(canvasFonts(doc, doc.pages[0]!).sort()).toEqual(["Caveat", "Geist"]);
  });
});
