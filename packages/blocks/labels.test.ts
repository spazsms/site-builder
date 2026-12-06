import { describe, expect, it } from "vitest";
import { blockLabels, blocks } from "./index";

describe("blockLabels", () => {
  it("names every registered block", () => {
    for (const block of blocks) expect(blockLabels[block.type], block.type).toBeTruthy();
    expect(blockLabels["scene.orbit"]).toBe("Orbit showcase");
  });
});
