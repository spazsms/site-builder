import { describe, expect, it } from "vitest";
import { renderDemo } from "../render-demo";
import { schema } from "./schema";

describe("content.cta", () => {
  it("renders the demo section", () => {
    const html = renderDemo("content.cta");
    expect(html).toContain('aria-labelledby="cta-heading"');
    expect(html).toContain('<h2 id="cta-heading"');
    expect(html).toContain('href="/contact"');
    expect(html).not.toContain("data-unknown-block");
  });

  it("accepts empty props", () => {
    expect(schema.parse({})).toEqual({ actions: [] });
  });

  it("rejects a script link", () => {
    const actions = [{ label: "x", href: "javascript:alert(1)" }];
    expect(schema.safeParse({ actions }).success).toBe(false);
  });
});
