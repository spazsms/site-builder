import { describe, expect, it } from "vitest";
import { renderDemo } from "../render-demo";
import { schema } from "./schema";

describe("content.hero", () => {
  it("renders the demo section", () => {
    const html = renderDemo("content.hero");
    expect(html).toContain("<h1");
    expect(html).toContain("Kestrel holds the horizon");
    expect(html).toContain('href="/specs"');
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
