import { describe, expect, it } from "vitest";
import { MAX_CANVASES, createSlots } from "./slots";

describe("canvas slots", () => {
  it("lets four run, and the next one only when one leaves", () => {
    const slots = createSlots();
    const leave = ["a", "b", "c", "d", "e"].map((id) => slots.join(id));
    expect(MAX_CANVASES).toBe(4);
    expect(["a", "b", "c", "d", "e"].filter(slots.has)).toEqual(["a", "b", "c", "d"]);
    leave[1]!();
    expect(["a", "c", "d", "e"].filter(slots.has)).toEqual(["a", "c", "d", "e"]);
  });

  it("puts one that is asked for first, as in an open modal, ahead of the page's", () => {
    const slots = createSlots();
    ["a", "b", "c", "d"].forEach((id) => slots.join(id));
    slots.join("modal", true);
    expect(slots.has("modal")).toBe(true);
    expect(slots.has("d")).toBe(false);
  });
});
