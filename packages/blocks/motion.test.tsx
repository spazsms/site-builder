// @vitest-environment jsdom
import { createRegistry, SiteRenderer } from "@site-builder/renderer";
import { migrate, type Section } from "@site-builder/schema";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import demo from "../../templates/demo.json";
import { blocks } from "./index";

const motion = vi.hoisted(() => ({
  animate: vi.fn<() => { stop: () => void }>(() => ({ stop: () => {} })),
  inView: vi.fn<(element: Element, enter: () => void) => () => void>(() => () => {}),
  stagger: vi.fn<() => number>(() => 0),
}));
vi.mock("motion", () => motion);
vi.mock("lenis", () => ({
  default: class {
    destroy() {}
  },
}));

const doc = migrate(demo);
let reduced = false;
let top = 0;

function show(type: string, level: "off" | "subtle" | "full" = "full") {
  const section: Section = doc.pages[0]!.sections.find((candidate) => candidate.type === type)!;
  const site = { ...doc, theme: { ...doc.theme, motion: level } };
  return render(
    <SiteRenderer
      doc={site}
      page={{ ...doc.pages[0]!, sections: [section] }}
      registry={createRegistry(blocks)}
    />,
  );
}

const words = () => [...document.querySelectorAll<HTMLElement>("[data-word]")];
const counts = () => [...document.querySelectorAll("[data-count]")].map((node) => node.textContent);

beforeEach(() => {
  reduced = false;
  top = 5000;
  vi.clearAllMocks();
  vi.stubGlobal("innerHeight", 1000);
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("reduce") ? reduced : true,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    () => ({ top, left: 0, width: 1000, height: 3000 }) as DOMRect,
  );
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("reveal animations", () => {
  it("hides words below the fold, then plays them when they scroll into view", async () => {
    const view = show("motion.split-text");
    await vi.waitFor(() => expect(motion.inView).toHaveBeenCalled());
    expect(words()[0]!.style.opacity).toBe("0");
    expect(motion.animate).not.toHaveBeenCalled();
    act(() => motion.inView.mock.calls[0]![1]());
    expect(motion.animate).toHaveBeenCalledOnce();
    const heading = words();
    view.unmount();
    expect(heading[0]!.hasAttribute("style")).toBe(false);
  });

  it("counts up from zero and puts the final values back", async () => {
    const view = show("motion.counters");
    await vi.waitFor(() => expect(motion.inView).toHaveBeenCalled());
    expect(counts()).toEqual(["0", "0", "0"]);
    const nodes = [...document.querySelectorAll("[data-count]")];
    view.unmount();
    expect(nodes.map((node) => node.textContent)).toEqual(["249", "30", "60"]);
  });

  it("leaves content that is already on screen alone", async () => {
    top = 100;
    show("motion.split-text");
    await vi.dynamicImportSettled();
    expect(motion.inView).not.toHaveBeenCalled();
  });

  it.each(["motion.split-text", "motion.counters"])(
    "does not animate %s under reduced motion",
    async (type) => {
      reduced = true;
      show(type);
      await vi.dynamicImportSettled();
      expect(motion.inView).not.toHaveBeenCalled();
    },
  );
});

describe("motion.marquee", () => {
  it("scrolls with a button that pauses and resumes it", () => {
    show("motion.marquee");
    const strip = document.querySelector(".sb-marquee")!;
    fireEvent.click(screen.getByRole("button", { name: "Pause scrolling text" }));
    expect(strip.getAttribute("data-paused")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Play scrolling text" }));
    expect(strip.getAttribute("data-paused")).toBe("false");
  });

  it.each([
    ["under reduced motion", true, "full"],
    ["at the subtle level", false, "subtle"],
  ] as const)("is a still list %s", (_name, isReduced, level) => {
    reduced = isReduced;
    show("motion.marquee", level);
    expect(document.querySelector(".sb-marquee")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getAllByText("Folds flat")).toHaveLength(1);
  });
});

describe("hero.parallax", () => {
  const stage = () =>
    document.querySelector<HTMLElement>("[data-layer]")!.parentElement!.parentElement!;

  it("writes scroll and pointer offsets to CSS variables", () => {
    vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame"] });
    top = 0;
    show("hero.parallax");
    top = -1000;
    act(() => {
      window.dispatchEvent(new Event("scroll"));
      vi.advanceTimersToNextFrame();
    });
    // The nearest layer (depth 0.9) rises 180 px, so it is that much taller than the stage.
    const near = document.querySelector<HTMLElement>('[data-layer="ast_ground"]')!;
    expect(near.style.height).toBe("calc(100% + 180px)");
    // A 3000 px track in a 1000 px window, scrolled 1000 of 2000 px.
    expect(stage().style.getPropertyValue("--p")).toBe("0.5");
    top = 0;
    fireEvent(stage(), new MouseEvent("pointermove", { clientX: 1000, clientY: 0 }));
    expect(stage().style.getPropertyValue("--mx")).toBe("0.5");
  });

  it("ignores the pointer at the subtle level", () => {
    show("hero.parallax", "subtle");
    fireEvent(stage(), new MouseEvent("pointermove", { clientX: 1000, clientY: 0 }));
    expect(stage().style.getPropertyValue("--mx")).toBe("");
  });

  it("holds every layer still under reduced motion", () => {
    reduced = true;
    show("hero.parallax");
    const layers = [...document.querySelectorAll<HTMLElement>("[data-layer]")];
    expect(layers).toHaveLength(3);
    expect(layers.every((layer) => !layer.style.transform)).toBe(true);
  });
});
