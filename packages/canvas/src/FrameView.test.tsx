import { canvasSite, shape, textItem } from "@site-builder/schema/testing/canvas";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CanvasSite } from "./CanvasSite";
import { FrameView } from "./FrameView";

const doc = canvasSite();
const frame = (shapes: ReturnType<typeof shape>[], w = 960) => ({ w, h: 600, shapes });
const html = (shapes: ReturnType<typeof shape>[], w?: number) =>
  renderToStaticMarkup(<FrameView doc={doc} frame={frame(shapes, w)} />);

describe("FrameView", () => {
  const low = shape("low", [textItem("a", "LOW")], { x: 0, y: 300 });
  const high = shape("high", [textItem("b", "HIGH")], { x: 500, y: 0 });

  it("puts the DOM in reading order and lets z-index carry the paint order", () => {
    // The array is the paint order: `low` is first, so it is painted below `high`.
    const out = html([low, high]);
    expect(out.indexOf("HIGH")).toBeLessThan(out.indexOf("LOW"));
    expect(out).toMatch(/--y:0;--w:480;--h:384;--z:2/);
    expect(out).toMatch(/--y:300;--w:480;--h:384;--z:1/);
  });

  it("tells the stylesheet where the desktop layout starts", () => {
    expect(html([low])).toContain("--from:768");
    expect(html([low], 480)).toContain("--from:0");
  });

  it("gives every shape its mode for a tablet and a phone", () => {
    const wide = shape("wide", [], { w: 912 });
    expect(html([wide])).toContain('data-tablet="shrink"');
    expect(html([wide])).toContain('data-phone="reflow"');
  });

  it("clips a free shape to its outline, in percent of its size", () => {
    const free = shape("free", [textItem("t", "x")], {
      type: "free",
      points: [
        [0, 0],
        [1, 0.5],
        [0, 1],
      ],
    });
    expect(html([free])).toContain("--clip:polygon(0% 0%, 100% 50%, 0% 100%)");
    expect(html([low])).not.toContain("--clip");
  });

  it("lets a page grow with its shapes, and a modal keep its height", () => {
    const tall = shape("tall", [], { y: 700, h: 500 });
    expect(html([tall])).toContain("--fh:1200");
    const modal = renderToStaticMarkup(<FrameView doc={doc} frame={frame([tall])} grows={false} />);
    expect(modal).toContain("--fh:600");
  });
});

describe("CanvasSite", () => {
  it("draws the page's canvas in the main landmark", () => {
    const page = doc.pages[0]!;
    const out = renderToStaticMarkup(<CanvasSite doc={doc} page={page} />);
    expect(out).toContain('<main id="main-content"');
    expect(out).toContain("Small enough to lose.");
    expect(out).toContain("--site-bg");
  });

  it("draws nothing for a section page", () => {
    const page = { ...doc.pages[0]!, canvas: undefined };
    expect(renderToStaticMarkup(<CanvasSite doc={doc} page={page} />)).toBe("");
  });
});
