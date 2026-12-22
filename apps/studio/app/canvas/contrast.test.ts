import { describe, expect, it } from "vitest";
import { canvasSite, shape, textItem } from "../../../../packages/schema/testing/canvas";
import type { Item } from "@site-builder/schema";
import { contrastMessage, contrastRatio, isLarge, lowContrast, textColour } from "./contrast";

const doc = canvasSite();
const theme = { ...doc.theme, colors: { bg: "#ffffff", ink: "#10131c", accent: "#d4440f" } };
const text = (change: Record<string, unknown>) =>
  ({ ...textItem("t", "Hi"), ...change }) as Extract<Item, { type: "text" }>;

describe("contrast", () => {
  it("is 21 for black on white and 1 for the same colour", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#336699", "#336699")).toBe(1);
  });

  it("does not care which colour is the text", () => {
    expect(contrastRatio("#C6CEDB", "#ffffff")).toBe(contrastRatio("#ffffff", "#C6CEDB"));
  });
});

describe("the warning", () => {
  const plain = shape("s", []);

  it("shows for #C6CEDB on white", () => {
    const found = lowContrast(text({ color: "#C6CEDB", size: 16, role: "body" }), plain, theme);
    expect(found).not.toBeNull();
    expect(found!.ratio).toBeCloseTo(1.6, 1);
    expect(found!.needed).toBe(4.5);
    expect(contrastMessage(found!)).toBe(
      "Low contrast: 1.6:1. This text needs 4.5:1 to be easy to read.",
    );
  });

  it("asks only 3:1 of large text", () => {
    // #8A93A6 on white is about 3.1:1: too little for body text, enough for a large one.
    const grey = { color: "#8A93A6", role: "body" };
    expect(lowContrast(text({ ...grey, size: 16 }), plain, theme)).not.toBeNull();
    expect(lowContrast(text({ ...grey, size: 28 }), plain, theme)).toBeNull();
  });

  it("is quiet for text that reads", () => {
    expect(lowContrast(text({ color: null, size: 16 }), plain, theme)).toBeNull();
  });

  it("measures against the shape's fill, and the ink that goes with it by default", () => {
    const dark = shape("s", [], { fill: "#10131c" });
    // No colour of its own: white ink on a dark fill, which reads.
    expect(textColour(text({ color: null }), dark, theme)).toBe("#ffffff");
    expect(lowContrast(text({ color: null, size: 16 }), dark, theme)).toBeNull();
    // Its own dark grey on the dark fill does not.
    expect(lowContrast(text({ color: "#222222", size: 16 }), dark, theme)).not.toBeNull();
  });

  it("does not guess a tint it cannot know", () => {
    const tinted = shape("s", [], { fill: "match" });
    expect(lowContrast(text({ color: "#C6CEDB", size: 16 }), tinted, theme)).toBeNull();
  });

  it("calls 24 px, and a title of 19 px, large", () => {
    expect(isLarge({ size: 24, role: "body" })).toBe(true);
    expect(isLarge({ size: 23, role: "body" })).toBe(false);
    expect(isLarge({ size: 19, role: "title" })).toBe(true);
    expect(isLarge({ size: 18, role: "title" })).toBe(false);
  });
});
