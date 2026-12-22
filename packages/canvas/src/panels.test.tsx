// @vitest-environment jsdom
import type { Item, SiteDocument } from "@site-builder/schema";
import { canvasSite, shape } from "@site-builder/schema/testing/canvas";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CanvasSite } from "./CanvasSite";

const panel = (id: string, heading: string) => ({
  id,
  heading,
  text: `About ${heading}`,
  assetId: null,
  bg: "#10131c",
  fg: "#ffffff",
});
const item = (type: "track" | "stack"): Item => ({
  id: type,
  type,
  x: 0,
  y: 0,
  w: 480,
  h: 360,
  panels: [panel(`${type}-a`, "Kitchen"), panel(`${type}-b`, "Bike")],
});

function docWith(type: "track" | "stack", motion: "full" | "off"): SiteDocument {
  const base = canvasSite();
  return {
    ...base,
    modals: [],
    theme: { ...base.theme, motion },
    pages: [{ ...base.pages[0]!, canvas: { w: 960, h: 1200, shapes: [shape("s", [item(type)])] } }],
  };
}
const draw = (doc: SiteDocument) => render(<CanvasSite doc={doc} page={doc.pages[0]!} />);

vi.stubGlobal("matchMedia", () => ({
  matches: false,
  addEventListener: () => {},
  removeEventListener: () => {},
}));
afterEach(cleanup);

describe.each([
  ["track", "Gallery, scrolls sideways"],
  ["stack", "Cards that stack as you scroll"],
] as const)("%s", (type, name) => {
  it("is a list of every panel in a box that the keyboard can scroll", () => {
    draw(docWith(type, "full"));
    const region = screen.getByRole("region", { name });
    expect(region.tabIndex).toBe(0);
    expect(region.hasAttribute("data-motion")).toBe(true);
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByRole("heading", { name: "Bike" })).toBeTruthy();
    expect(screen.getByText("About Bike")).toBeTruthy();
  });

  it("is a plain list on a site with motion off", () => {
    draw(docWith(type, "off"));
    expect(screen.getByRole("region", { name }).hasAttribute("data-motion")).toBe(false);
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });
});
