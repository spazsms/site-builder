// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { capturePoster, cropOf } from "./poster";

describe("cropOf", () => {
  const viewport = { width: 1000, height: 500 };

  it("maps the view's rectangle onto the canvas pixels", () => {
    expect(
      cropOf(
        { left: 100, top: 50, width: 400, height: 200 },
        { width: 2000, height: 1000 },
        viewport,
      ),
    ).toEqual({ x: 200, y: 100, width: 800, height: 400 });
  });

  it("keeps the part of a view that is inside the canvas", () => {
    expect(
      cropOf(
        { left: -100, top: 400, width: 300, height: 300 },
        { width: 1000, height: 500 },
        viewport,
      ),
    ).toEqual({ x: 0, y: 400, width: 200, height: 100 });
  });

  it("is empty for a view wholly off screen", () => {
    const crop = cropOf(
      { left: 0, top: 900, width: 100, height: 100 },
      { width: 1000, height: 500 },
      viewport,
    );
    expect(crop.height).toBeLessThan(0);
  });
});

describe("capturePoster", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  function setup(sizes: number[]) {
    const canvas = document.createElement("canvas");
    canvas.setAttribute("data-engine", "");
    canvas.width = 1000;
    canvas.height = 500;
    document.body.append(canvas);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((done) =>
      done(new Blob(["x"])),
    );
    vi.stubGlobal("innerWidth", 1000);
    vi.stubGlobal("innerHeight", 500);
    vi.stubGlobal("requestAnimationFrame", (run: () => void) => setTimeout(run, 0));
    // The view is tiny for the first frames (a scroll still settling), then full size.
    const area = document.createElement("div");
    let frame = 0;
    area.getBoundingClientRect = () => {
      const size = sizes[Math.min(frame++, sizes.length - 1)] ?? 0;
      return { left: 0, top: 0, width: size, height: size } as DOMRect;
    };
    return area;
  }

  it("tries again on a later frame when the view is still too small", async () => {
    const area = setup([0, 2, 400]);
    expect(await capturePoster(() => area)).toBeInstanceOf(Blob);
  });

  it("gives up with null when the view never shows", async () => {
    const area = setup([0]);
    vi.spyOn(performance, "now").mockReturnValueOnce(0).mockReturnValue(10_000);
    expect(await capturePoster(() => area)).toBeNull();
  });

  it("is null when there is no canvas to copy", async () => {
    const area = setup([400]);
    document.querySelector("canvas")?.remove();
    vi.spyOn(performance, "now").mockReturnValueOnce(0).mockReturnValue(10_000);
    expect(await capturePoster(() => area)).toBeNull();
  });
});
