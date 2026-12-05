import { describe, expect, it } from "vitest";
import { renderDemo } from "../render-demo";
import { schema } from "./schema";

describe("motion.counters", () => {
  it("renders the demo section with all its copy before scripts run", () => {
    const html = renderDemo("motion.counters");
    expect(html).toContain("<dl");
    expect(html).toContain('data-count="249"');
    expect(html).toContain("Example figures");
    expect(html).not.toContain("data-unknown-block");
  });

  it("accepts empty props", () => {
    expect(schema.parse({})).toEqual({ items: [] });
  });

  it("rejects unsafe input", () => {
    expect(schema.safeParse({ items: [{ value: -1, label: "x" }] }).success).toBe(false);
  });
});
