import { createRegistry, SiteRenderer } from "@site-builder/renderer";
import { migrate } from "@site-builder/schema";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import demo from "../../templates/demo.json";
import { blocks } from "./index";

// The studio's "Add section" builds a new section from `schema.parse({})`: it must render.
describe("a section made from default props", () => {
  const doc = migrate(demo);
  it.each(blocks.map((block) => block.type))("%s renders and carries its id", (type) => {
    const block = blocks.find((candidate) => candidate.type === type)!;
    const section = {
      id: "added-1",
      type,
      props: block.schema.parse({}) as Record<string, unknown>,
    };
    const page = { ...doc.pages[0]!, sections: [section] };
    const html = renderToStaticMarkup(
      <SiteRenderer doc={doc} page={page} registry={createRegistry(blocks)} />,
    );
    expect(html).toContain('data-section-id="added-1"');
    // Not /invalid/: form controls carry `aria-invalid:` utility classes.
    expect(html).not.toMatch(/data-unknown-block|not available yet/);
  });
});
