import { createRegistry, SiteRenderer } from "@site-builder/renderer";
import { migrate } from "@site-builder/schema";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import demo from "../../../templates/demo.json";
import { blocks } from "../index";
import { schema } from "./schema";

const doc = migrate(demo);
const section = doc.pages[0]!.sections.find((candidate) => candidate.type === "content.footer")!;

describe("content.footer", () => {
  it("renders the demo section as a footer with its links", () => {
    const page = { ...doc.pages[0]!, sections: [section] };
    const html = renderToStaticMarkup(
      <SiteRenderer doc={doc} page={page} registry={createRegistry(blocks)} />,
    );
    expect(html).toContain(`<footer id="${section.id}"`);
    expect(html).toContain('href="/specs"');
    expect(html).not.toContain("data-unknown-block");
  });

  it("accepts empty props", () => {
    expect(schema.parse({})).toEqual({ links: [] });
  });

  it.each(["javascript:alert(1)", "data:text/html,x", "//evil.example"])(
    "rejects the link %s",
    (href) => {
      expect(schema.safeParse({ links: [{ label: "x", href }] }).success).toBe(false);
    },
  );
});
