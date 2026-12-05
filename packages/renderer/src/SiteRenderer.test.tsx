import { migrate, type Page } from "@site-builder/schema";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import demo from "../../../templates/demo.json";
import { createRegistry, defineBlock, SiteRenderer, useAsset, type BlockRegistry } from "./index";

const doc = migrate(demo);

const title = defineBlock({
  type: "test.title",
  schema: z.object({ text: z.string() }),
  component: ({ id, props }) => <h1 id={id}>{props.text}</h1>,
});

const model = defineBlock({
  type: "test.model",
  schema: z.object({ assetId: z.string() }),
  component: function Model({ props }) {
    return <p>{useAsset(props.assetId)?.url ?? "missing"}</p>;
  },
});

function render(sections: Page["sections"], registry: BlockRegistry = createRegistry([title])) {
  const page = { ...doc.pages[0]!, sections };
  return renderToStaticMarkup(<SiteRenderer doc={doc} page={page} registry={registry} />);
}

describe("SiteRenderer", () => {
  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders a registered block with its section id and props", () => {
    const html = render([{ id: "intro", type: "test.title", props: { text: "Hello" } }]);
    expect(html).toContain('<h1 id="intro">Hello</h1>');
  });

  it.each([
    ["an unknown type", { id: "bad", type: "test.nope", props: {} }],
    ["bad props", { id: "bad", type: "test.title", props: { text: 1 } }],
  ])("shows a placeholder for %s and keeps the other sections", (_name, section) => {
    const html = render([section, { id: "ok", type: "test.title", props: { text: "Still here" } }]);
    expect(html).toContain(`data-unknown-block="${section.type}"`);
    expect(html).toContain("Still here");
    expect(console.warn).toHaveBeenCalledOnce();
  });

  it("keeps chrome blocks outside <main>", () => {
    const bar = defineBlock({
      type: "test.bar",
      schema: z.object({}),
      component: ({ id }) => <div id={id} />,
      outsideMain: true,
    });
    const html = render(
      [
        { id: "top", type: "test.bar", props: {} },
        { id: "body", type: "test.title", props: { text: "Body" } },
        { id: "bottom", type: "test.bar", props: {} },
      ],
      createRegistry([title, bar]),
    );
    expect(html).toMatch(/id="top".*<main[^>]*>.*id="body".*<\/main>.*id="bottom"/);
  });

  it("sets the theme as CSS variables and keeps a hostile font name inside its quotes", () => {
    const hostile = {
      ...doc,
      theme: { ...doc.theme, fonts: { heading: 'x"; color: red', body: "Inter" } },
    };
    const html = renderToStaticMarkup(
      <SiteRenderer doc={hostile} page={doc.pages[1]!} registry={createRegistry([])} />,
    );
    expect(html).toContain("--site-accent:#ff4a3d");
    expect(html).toContain("--site-radius:16px");
    expect(html).toContain("--site-font-heading:&quot;x\\&quot;; color: red&quot;");
  });

  it("gives blocks the document's assets by id", () => {
    const registry = createRegistry([model]);
    const section = (assetId: string) => [{ id: "m", type: "test.model", props: { assetId } }];
    expect(render(section("ast_kestrel"), registry)).toContain("/assets/kestrel.glb");
    expect(render(section("constructor"), registry)).toContain("missing");
  });
});

describe("createRegistry", () => {
  it("refuses to register a type twice", () => {
    expect(() => createRegistry([title, title])).toThrow(/test\.title/);
  });
});
