import { describe, expect, it } from "vitest";
import { renderDemo } from "../render-demo";
import { schema } from "./schema";

describe("hero.parallax", () => {
  it("renders the demo section with all its copy before scripts run", () => {
    const html = renderDemo("hero.parallax");
    expect(html).toContain("<h1");
    expect(html).toContain("Kestrel holds the horizon");
    expect(html).toContain('src="/assets/parallax-near.svg"');
    expect(html).toContain('alt=""');
    expect(html).not.toContain("data-unknown-block");
  });

  it("accepts empty props", () => {
    expect(schema.parse({})).toEqual({ actions: [], layers: [] });
  });

  it("rejects unsafe input", () => {
    expect(
      schema.safeParse({ actions: [{ label: "x", href: "javascript:alert(1)" }] }).success,
    ).toBe(false);
  });
});
