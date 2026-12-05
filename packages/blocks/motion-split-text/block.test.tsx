import { describe, expect, it } from "vitest";
import { renderDemo } from "../render-demo";
import { schema } from "./schema";

describe("motion.split-text", () => {
  it("renders the demo section with all its copy before scripts run", () => {
    const html = renderDemo("motion.split-text");
    expect(html).toContain('<span class="sr-only">Steady footage, from any angle</span>');
    expect(html).toContain("data-word");
    expect(html).not.toContain("data-unknown-block");
  });

  it("accepts empty props", () => {
    expect(schema.parse({})).toEqual({});
  });

  it("rejects unsafe input", () => {
    expect(schema.safeParse({ text: "x".repeat(201) }).success).toBe(false);
  });
});
