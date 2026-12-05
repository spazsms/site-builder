import { describe, expect, it } from "vitest";
import { renderDemo } from "../render-demo";
import { schema } from "./schema";

describe("content.pricing", () => {
  it("renders the demo section", () => {
    const html = renderDemo("content.pricing");
    expect(html).toContain('<h2 id="pricing-heading"');
    expect(html).toContain("Recommended");
    expect(html).toContain('class="sr-only"');
    expect(html).toContain("demo product");
    expect(html).not.toContain("data-unknown-block");
  });

  it("accepts empty props", () => {
    expect(schema.parse({})).toEqual({ plans: [] });
  });

  it("rejects a script link", () => {
    const action = { label: "x", href: "javascript:alert(1)" };
    expect(schema.safeParse({ plans: [{ name: "n", price: "p", action }] }).success).toBe(false);
  });
});
