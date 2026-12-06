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
  vi.fn<(props: { snap: boolean; onError: () => void }) => null>(() => null),
);
vi.mock("./scene", () => ({ OrbitScene: scene }));
vi.mock("lenis", () => ({
  default: class {
    destroy() {}
  },
}));

const doc = migrate(demo);
const orbit = doc.pages[0]!.sections.find((section) => section.type === "scene.orbit")!;
let reduced = false;
let top = 0;

function show(props: Record<string, unknown> = {}) {
  const section = { ...orbit, props: { ...orbit.props, ...props } };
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
    () => ({ top, height: 7000 }) as DOMRect,
  );
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("scene.orbit", () => {
  it("fills in defaults and accepts empty props", () => {
    expect(schema.parse({})).toEqual({
      hold: 0.3,
      smoothing: "medium",
      fallbacks: { poster: true, reducedMotionCut: true },
      stations: [],
    });
  });

  it("rejects a camera straight overhead and an unbounded target", () => {
    const station = { az: 0, polar: 0, radius: 5, target: [0, 0, 0], side: "left", label: "x" };
    expect(schema.safeParse({ stations: [station] }).success).toBe(false);
    const far = { ...station, polar: 90, target: [0, 0, 1e9] };
    expect(schema.safeParse({ stations: [far] }).success).toBe(false);
  });

  it("is a poster and a readable list without WebGL", () => {
    device.tier = "static";
    show();
    expect(headings()).toHaveLength(6);
    expect(document.querySelector("img")!.getAttribute("src")).toBe("/assets/kestrel-poster.jpg");
    expect(document.querySelector("[data-active]")).toBeNull();
    expect(scene).not.toHaveBeenCalled();
  });

  it("loads the 3D scene and shows one card at a time as the track scrolls", async () => {
    vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame"] });
    show();
    await act(() => vi.dynamicImportSettled());
    expect(scene).toHaveBeenCalled();
    expect(scene.mock.lastCall![0].snap).toBe(false);
    expect(headings()).toHaveLength(6);
    const scrollTo = (value: number) =>
      act(() => {
        top = -value * 6000;
        window.dispatchEvent(new Event("scroll"));
        vi.advanceTimersToNextFrame();
      });
    scrollTo(0.4);
    expect(active()).toEqual(["false", "false", "true", "false", "false", "false"]);
    // Halfway between stations no card shows.
    scrollTo(0.5);
    expect(active()).not.toContain("true");
  });

  it("cuts between stations under reduced motion", async () => {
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
    expect(headings()).toHaveLength(6);
  });
});
