import { describe, expect, it } from "vitest";
import { renderDemo } from "../render-demo";
import { schema } from "./schema";

describe("content.faq", () => {
  it("renders the demo section", () => {
    const html = renderDemo("content.faq");
    expect(html).toContain('<h2 id="faq-heading"');
    expect(html).toContain("<details");
    expect(html).toContain("<summary");
    expect(html).not.toContain("data-unknown-block");
  });

  it("accepts empty props", () => {
    expect(schema.parse({})).toEqual({ items: [] });
  });

  it("rejects oversized text", () => {
    expect(schema.safeParse({ items: [{ question: "x".repeat(161), answer: "y" }] }).success).toBe(
      false,
    );
  });
});
