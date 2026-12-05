import { describe, expect, it } from "vitest";
import { renderDemo } from "../render-demo";
import { schema } from "./schema";

describe("content.features", () => {
  it("renders the demo section", () => {
    const html = renderDemo("content.features");
    expect(html).toContain('<h2 id="features-heading"');
    expect(html).toContain("<ul");
    expect(html).toContain("<h3");
    expect(html).toContain("Folds flat");
    expect(html).not.toContain("data-unknown-block");
  });

  it("accepts empty props", () => {
    expect(schema.parse({})).toEqual({ items: [] });
  });

  it("rejects oversized text", () => {
    expect(schema.safeParse({ items: [{ title: "x".repeat(61), body: "y" }] }).success).toBe(false);
  });
});
