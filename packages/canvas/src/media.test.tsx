// @vitest-environment jsdom
import type { Item, SiteDocument } from "@site-builder/schema";
import { canvasSite, shape } from "@site-builder/schema/testing/canvas";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CanvasSite } from "./CanvasSite";

const at = { x: 0, y: 0, w: 360, h: 216 };
const gif = (assetId: string | null): Item => ({
  ...at,
  id: "gif",
  type: "gif",
  assetId,
  alt: "A speaker spinning",
  action: { type: "none" },
});
const video = (assetId: string | null): Item => ({
  ...at,
  id: "video",
  type: "video",
  assetId,
  label: "Unboxing",
  action: { type: "none" },
});
const pdf = (assetId: string | null, label = "Spec sheet"): Item => ({
  ...at,
  id: "pdf",
  type: "pdf",
  assetId,
  label,
  action: { type: "none" },
});

const file = (kind: "gif" | "video" | "pdf" | "image", url: string, bytes = 120_000) => ({
  kind,
  url,
  bytes,
  originalBytes: bytes,
});

function docWith(...items: Item[]): SiteDocument {
  const base = canvasSite();
  return {
    ...base,
    modals: [],
    assets: {
      ...base.assets,
      ast_gif: file("gif", "/assets/loop.gif"),
      ast_video: file("video", "/assets/clip.webm", 2_400_000),
      ast_pdf: file("pdf", "/assets/spec.pdf"),
    },
    pages: [{ ...base.pages[0]!, canvas: { w: 960, h: 1200, shapes: [shape("s", items)] } }],
  };
}
const html = (doc: SiteDocument) =>
  renderToStaticMarkup(<CanvasSite doc={doc} page={doc.pages[0]!} />);

describe("video", () => {
  it("has controls and never plays by itself, so never with sound", () => {
    const out = html(docWith(video("ast_video")));
    expect(out).toMatch(/<video[^>]* controls=""/);
    expect(out).toContain('src="/assets/clip.webm"');
    expect(out).toContain('aria-label="Unboxing"');
    expect(out).not.toMatch(/autoplay|autoPlay/i);
  });

  it("draws nothing for a file that is not a video, or is missing", () => {
    expect(html(docWith(video("ast_pdf")))).not.toContain("<video");
    expect(html(docWith(video("ast_gone")))).not.toContain("<video");
    expect(html(docWith(video(null)))).not.toContain("<video");
  });
});

describe("pdf", () => {
  it("is a card with the name and a link that opens the file in its own tab", () => {
    const out = html(docWith(pdf("ast_pdf")));
    expect(out).toMatch(
      /<a class="cv-pdf" href="\/assets\/spec.pdf" target="_blank" rel="noopener"/,
    );
    expect(out).toContain("Spec sheet");
    expect(out).toContain("PDF, 120 KB");
    expect(out).toContain("(opens in a new tab)");
  });

  it("names a card with no label, and draws nothing for another kind of file", () => {
    expect(html(docWith(pdf("ast_pdf", "  ")))).toContain("PDF document");
    expect(html(docWith(pdf("ast_video")))).not.toContain("cv-pdf");
  });
});

describe("gif", () => {
  it("is an ordinary image until the script runs, with no button that does nothing", () => {
    const out = html(docWith(gif("ast_gif")));
    expect(out).toMatch(/<img[^>]* src="\/assets\/loop.gif"/);
    expect(out).toContain('alt="A speaker spinning"');
    expect(out).not.toContain("<button");
  });

  it("draws nothing for a file that is not a picture", () => {
    expect(html(docWith(gif("ast_pdf")))).not.toContain("<img");
    expect(html(docWith(gif(null)))).not.toContain("<img");
  });
});

describe("a GIF in the browser", () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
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
  const show = (motion: "full" | "off") => {
    const doc = docWith(gif("ast_gif"));
    doc.theme = { ...doc.theme, motion };
    render(<CanvasSite doc={doc} page={doc.pages[0]!} />);
  };

  it("plays, and a button pauses it on its first frame", () => {
    show("full");
    expect(document.querySelector("img.cv-image")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Pause animation" }));
    expect(document.querySelector("img")).toBeNull();
    const still = screen.getByRole("img", { name: "A speaker spinning" });
    expect(still.tagName).toBe("CANVAS");
    fireEvent.click(screen.getByRole("button", { name: "Play animation" }));
    expect(document.querySelector("img.cv-image")).not.toBeNull();
  });

  it("stops on its first frame when motion is off, and can be played", () => {
    show("off");
    expect(document.querySelector("img")).toBeNull();
    expect(screen.getByRole("img", { name: "A speaker spinning" }).tagName).toBe("CANVAS");
    fireEvent.click(screen.getByRole("button", { name: "Play animation" }));
    expect(document.querySelector("img.cv-image")).not.toBeNull();
  });
});
