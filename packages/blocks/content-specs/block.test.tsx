import { describe, expect, it } from "vitest";
import { renderDemo } from "../render-demo";
import { schema } from "./schema";

describe("content.specs", () => {
  it("renders the demo section", () => {
    const html = renderDemo("content.specs");
    expect(html).toContain('<h2 id="specs-table-heading"');
    expect(html).toContain('<th scope="row"');
    expect(html).toContain("Flight time");
    expect(html).toContain("demo product");
    expect(html).not.toContain("data-unknown-block");
  });

  it("accepts empty props", () => {
    expect(schema.parse({})).toEqual({ rows: [] });
  });

  it("rejects oversized text", () => {
    expect(schema.safeParse({ rows: [{ label: "x".repeat(61), value: "y" }] }).success).toBe(false);
  });
});
