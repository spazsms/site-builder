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
vi.mock("./scene", () => ({ RevealScene: scene }));
vi.mock("lenis", () => ({
  default: class {
    destroy() {}
  },
}));

const doc = migrate(demo);
const reveal = doc.pages[0]!.sections.find((section) => section.type === "scene.reveal")!;
let reduced = false;
let top = 0;

function show(props: Record<string, unknown> = {}) {
  const section = { ...reveal, props: { ...reveal.props, ...props } };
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
  [...document.querySelectorAll("[data-active]")].map((layer) => layer.getAttribute("data-active"));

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
    () => ({ top, height: 5000 }) as DOMRect,
  );
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("scene.reveal", () => {
  it("fills in defaults and accepts empty props", () => {
    expect(schema.parse({})).toEqual({
      sections: [],
      cover: 3.4,
      hold: 0.3,
      smoothing: "medium",
      fallbacks: { poster: true, reducedMotionCut: true },
    });
  });

  it("fills in each section's defaults", () => {
    const { sections } = schema.parse({ sections: [{ heading: "Light" }] });
    expect(sections[0]).toEqual({ heading: "Light", align: "center", turn: 0, tone: "default" });
  });

  it("rejects a headline that is too long, or a cover that is too small", () => {
    expect(schema.safeParse({ sections: [{ heading: "x".repeat(25) }] }).success).toBe(false);
    expect(schema.safeParse({ sections: [{ heading: "" }] }).success).toBe(false);
    expect(schema.safeParse({ cover: 1 }).success).toBe(false);
    expect(schema.safeParse({ sections: [{ heading: "Light", tone: "red" }] }).success).toBe(false);
  });

  it("is a poster and a readable list without WebGL", () => {
    device.tier = "static";
    show();
    expect(headings()).toHaveLength(3);
    expect(document.querySelector("img")!.getAttribute("src")).toBe("/assets/kestrel-poster.jpg");
    expect(document.querySelector("[data-active]")).toBeNull();
    expect(scene).not.toHaveBeenCalled();
  });

  it("is a readable list when it has no sections", () => {
    show({ sections: [] });
    expect(document.querySelector("section")!.id).toBe("reveal");
    expect(document.querySelector("h2")).toBeNull();
    expect(scene).not.toHaveBeenCalled();
  });

  it("loads the 3D scene and shows one headline at a time as the track scrolls", async () => {
    vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame"] });
    show();
    await act(() => vi.dynamicImportSettled());
    expect(scene).toHaveBeenCalled();
    expect(scene.mock.lastCall![0].snap).toBe(false);
    expect(headings()).toHaveLength(3);
    // Five poses (three sections and two covers) at 1.2 screens a move: 4 * 1.2 = 4.8 screens.
    expect(document.querySelector("section")!.style.height).toBe("580svh");
    const scrollTo = (value: number) =>
      act(() => {
        top = -value * 4000;
        window.dispatchEvent(new Event("scroll"));
        vi.advanceTimersToNextFrame();
      });
    expect(active()).toEqual(["true", "false", "false"]);
    // The headline changes halfway through a cover, not before.
    scrollTo(0.2);
    expect(active()).toEqual(["true", "false", "false"]);
    scrollTo(0.3);
    expect(active()).toEqual(["false", "true", "false"]);
    scrollTo(1);
    expect(active()).toEqual(["false", "false", "true"]);
  });

  it("cuts between sections under reduced motion, with no cover", async () => {
    reduced = true;
    show();
    await act(() => vi.dynamicImportSettled());
    expect(scene.mock.lastCall![0].snap).toBe(true);
    // Three poses, two moves: 1 + 2 * 1.2 = 3.4 screens.
    expect(document.querySelector("section")!.style.height).toBe("340svh");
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
    expect(headings()).toHaveLength(3);
  });
});
