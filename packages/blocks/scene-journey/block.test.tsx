// @vitest-environment jsdom
import { createRegistry, SiteRenderer, type DeviceTier } from "@site-builder/renderer";
import { migrate } from "@site-builder/schema";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import demo from "../../../templates/demo.json";
import { blocks } from "../index";
import { schema } from "./schema";

const device = vi.hoisted(() => ({ tier: "full" }));
vi.mock("@site-builder/renderer", async (original) => ({
  ...(await original<typeof import("@site-builder/renderer")>()),
  useDeviceTier: () => device.tier as DeviceTier,
}));
const scene = vi.hoisted(() =>
  vi.fn<(props: { snap: boolean; fog?: string; onError: () => void }) => null>(() => null),
);
vi.mock("./scene", () => ({ JourneyScene: scene }));
vi.mock("lenis", () => ({
  default: class {
    destroy() {}
  },
}));

const doc = migrate(demo);
const journey = doc.pages[0]!.sections.find((section) => section.type === "scene.journey")!;
let reduced = false;
let top = 0;

function show(props: Record<string, unknown> = {}) {
  const section = { ...journey, props: { ...journey.props, ...props } };
  return render(
    <SiteRenderer
      doc={doc}
      page={{ ...doc.pages[0]!, sections: [section] }}
      registry={createRegistry(blocks)}
    />,
  );
}

const headings = () => screen.getAllByRole("heading", { level: 2 }).map((node) => node.textContent);
const active = () =>
  [...document.querySelectorAll("[data-active]")].map((card) => card.getAttribute("data-active"));

beforeEach(() => {
  device.tier = "full";
  reduced = false;
  top = 0;
  scene.mockClear();
  vi.stubGlobal("innerHeight", 1000);
  vi.stubGlobal("matchMedia", () => ({
    matches: reduced,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(private callback: (entries: { isIntersecting: boolean }[]) => void) {}
      observe() {
        this.callback([{ isIntersecting: true }]);
      }
      disconnect() {}
    },
  );
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    () => ({ top, height: 4600 }) as DOMRect,
  );
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("scene.journey", () => {
  it("fills in defaults and accepts empty props", () => {
    expect(schema.parse({})).toEqual({
      milestones: [],
      camera: { back: 7, up: 2.5 },
      hold: 0.3,
      smoothing: "medium",
      fallbacks: { poster: true, reducedMotionCut: true },
    });
  });

  it("rejects a route that is too short or unbounded", () => {
    expect(schema.safeParse({ route: [[0, 0, 0]] }).success).toBe(false);
    expect(
      schema.safeParse({
        route: [
          [0, 0, 0],
          [0, 0, 1e9],
        ],
      }).success,
    ).toBe(false);
  });

  it("rejects milestones that are out of order or off the route", () => {
    const stop = (at: number) => ({ at, side: "left", label: "x" });
    expect(schema.safeParse({ milestones: [stop(0.5), stop(0.2)] }).success).toBe(false);
    expect(schema.safeParse({ milestones: [stop(0.5), stop(0.5)] }).success).toBe(false);
    expect(schema.safeParse({ milestones: [stop(0), stop(1.2)] }).success).toBe(false);
    expect(schema.safeParse({ milestones: [stop(0), stop(1)] }).success).toBe(true);
  });

  it("is a poster and a readable list without WebGL", () => {
    device.tier = "static";
    show();
    expect(headings()).toHaveLength(4);
    expect(document.querySelector("img")!.getAttribute("src")).toBe("/assets/kestrel-poster.jpg");
    expect(document.querySelector("[data-active]")).toBeNull();
    expect(scene).not.toHaveBeenCalled();
  });

  it("is a readable list when it has no route", () => {
    show({ route: undefined });
    expect(headings()).toHaveLength(4);
    expect(scene).not.toHaveBeenCalled();
  });

  it("loads the 3D scene and shows one card at a time as the track scrolls", async () => {
    vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame"] });
    show();
    await act(() => vi.dynamicImportSettled());
    expect(scene).toHaveBeenCalled();
    expect(scene.mock.lastCall![0].snap).toBe(false);
    expect(headings()).toHaveLength(4);
    const scrollTo = (value: number) =>
      act(() => {
        top = -value * 3600;
        window.dispatchEvent(new Event("scroll"));
        vi.advanceTimersToNextFrame();
      });
    scrollTo(0.34);
    expect(active()).toEqual(["false", "true", "false", "false"]);
    // Halfway between milestones no card shows.
    scrollTo(0.5);
    expect(active()).not.toContain("true");
  });

  it("cuts between milestones under reduced motion", async () => {
    reduced = true;
    show();
    await act(() => vi.dynamicImportSettled());
    expect(scene.mock.lastCall![0].snap).toBe(true);
  });

  it("shows the still fallback under reduced motion when cutting is turned off", () => {
    reduced = true;
    show({ fallbacks: { poster: true, reducedMotionCut: false } });
    expect(document.querySelector("[data-active]")).toBeNull();
    expect(scene).not.toHaveBeenCalled();
  });

  it("falls back to the poster and copy when the scene fails", async () => {
    show();
    await act(() => vi.dynamicImportSettled());
    act(() => scene.mock.lastCall![0].onError());
    expect(document.querySelector("[data-active]")).toBeNull();
    expect(headings()).toHaveLength(4);
  });
});
