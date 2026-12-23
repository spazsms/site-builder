// @vitest-environment jsdom
import { canvasSite, shape } from "@site-builder/schema/testing/canvas";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CanvasSite } from "./CanvasSite";

const SCREEN = 800;
/** How far below the screen the object is. */
let distance = 0;

/** Reports an element as near when the observer's bottom margin reaches down to it. */
class Observer {
  private readonly callback: IntersectionObserverCallback;
  private readonly reach: number;
  constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
    this.callback = callback;
    const margin = options?.rootMargin ?? "0px";
    const value = parseFloat(margin);
    this.reach = margin.split(" ")[0]!.endsWith("%") ? (value / 100) * SCREEN : value;
  }
  observe(target: Element) {
    const entry = { isIntersecting: distance <= this.reach, target } as IntersectionObserverEntry;
    this.callback([entry], this as unknown as IntersectionObserver);
  }
  disconnect() {}
}

function page() {
  const base = canvasSite();
  const object = shape("viewer", [
    {
      id: "object",
      x: 0,
      y: 0,
      w: 268,
      h: 232,
      type: "object",
      assetId: "ast_model",
      posterId: null,
      label: "Speaker",
      mode: "turn",
    },
  ]);
  const doc = {
    ...base,
    modals: [],
    assets: {
      ...base.assets,
      ast_model: {
        kind: "model" as const,
        url: "/assets/speaker.glb",
        bytes: 46_000,
        originalBytes: 46_000,
      },
    },
    pages: [{ ...base.pages[0]!, canvas: { w: 960, h: 1200, shapes: [object] } }],
  };
  return <CanvasSite doc={doc} page={doc.pages[0]!} />;
}

describe("a 3D object in the browser", () => {
  let probe: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    probe = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    vi.stubGlobal("IntersectionObserver", Observer);
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  // The first WebGL context stalls the main thread, so an object nobody is near must not make one.
  // One test: the tier is probed once a page, so a second test would find it already known.
  it("probes the device only once it is near enough to run", () => {
    distance = 500;
    act(() => void render(page()));
    expect(probe).not.toHaveBeenCalled();
    cleanup();
    distance = 100;
    act(() => void render(page()));
    expect(probe).toHaveBeenCalledWith("webgl2");
  });
});
