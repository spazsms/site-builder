import type { Section, SiteDocument } from "@site-builder/schema";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import blank from "../../../../templates/blank.json";
import { PreviewPane } from "./preview-pane";

const ORIGIN = "http://localhost:3000";
const doc = blank as unknown as SiteDocument;

const orbit: Section = {
  id: "orbit",
  type: "scene.orbit",
  props: { hold: 0.3, stations: [{ label: "Intro" }, { label: "Camera" }, { label: "Rotors" }] },
};
const hero: Section = { id: "hero", type: "content.hero", props: {} };

/** Mounts the pane and records what it posts to the preview iframe. */
function show({
  section = null,
  viewpoint = null,
  onSelect = () => {},
  onSelectViewpoint = () => {},
}: {
  section?: Section | null;
  viewpoint?: number | null;
  onSelect?: (id: string | null) => void;
  onSelectViewpoint?: (index: number) => void;
} = {}) {
  const view = render(
    <PreviewPane
      doc={doc}
      title="Blank / home · draft"
      pageId={doc.pages[0]!.id}
      section={section}
      viewpoint={viewpoint}
      onSelect={onSelect}
      onSelectViewpoint={onSelectViewpoint}
      previewOrigin={ORIGIN}
    />,
  );
  const frame = screen.getByTitle<HTMLIFrameElement>("Site preview");
  const post = vi.spyOn(frame.contentWindow!, "postMessage");
  /** A message as the preview would send it. */
  const fromPreview = (message: unknown, origin = ORIGIN) =>
    act(() => {
      window.dispatchEvent(
        new MessageEvent("message", {
          data: { channel: "site-builder", message },
          origin,
          source: frame.contentWindow,
        }),
      );
    });
  const sent = () =>
    post.mock.calls.map(([data]) => (data as { message: { type: string } }).message);
  const thumb = () => screen.getByRole("slider", { name: "Scroll position" });
  return { view, frame, fromPreview, sent, thumb };
}

// Radix's slider measures itself; jsdom has no ResizeObserver.
vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);

afterEach(cleanup);

describe("PreviewPane", () => {
  it("answers ready with the document, the page, the flags and the selection", () => {
    const { fromPreview, sent } = show();
    expect(sent()).toEqual([]);
    fromPreview({ type: "ready" });
    expect(sent().map((message) => message.type)).toEqual(["doc", "page", "flags", "select"]);
  });

  it("tells the preview when another page is chosen", () => {
    const { fromPreview, sent, view } = show();
    fromPreview({ type: "ready" });
    view.rerender(
      <PreviewPane
        doc={doc}
        title="Blank / home · draft"
        pageId="other"
        section={null}
        viewpoint={null}
        onSelect={() => {}}
        onSelectViewpoint={() => {}}
        previewOrigin={ORIGIN}
      />,
    );
    expect(sent().at(-1)).toEqual({ type: "page", pageId: "other" });
  });

  it("sends nothing before the preview is ready, then keeps it current", () => {
    const { fromPreview, sent } = show();
    fireEvent.click(screen.getByRole("button", { name: "Reduced motion" }));
    expect(sent()).toEqual([]);
    fromPreview({ type: "ready" });
    fireEvent.click(screen.getByRole("button", { name: "No WebGL" }));
    expect(sent().at(-1)).toEqual({ type: "flags", reducedMotion: true, noWebgl: true });
  });

  it("passes a click in the preview on as the selection, and drops other origins", () => {
    const onSelect = vi.fn();
    const { fromPreview } = show({ onSelect });
    fromPreview({ type: "select", sectionId: "hero" }, "https://evil.example");
    expect(onSelect).not.toHaveBeenCalled();
    fromPreview({ type: "select", sectionId: "hero" });
    expect(onSelect).toHaveBeenCalledWith("hero");
  });

  it("resizes the frame to the device width", () => {
    const { frame } = show();
    expect(frame.style.width).toBe("1440px");
    fireEvent.click(screen.getByRole("radio", { name: /Tablet/ }));
    expect(frame.style.width).toBe("768px");
    fireEvent.click(screen.getByRole("radio", { name: /Phone/ }));
    expect(frame.style.width).toBe("390px");
  });

  describe("scroll scrubber", () => {
    it("has one marker per viewpoint and none for a section without viewpoints", () => {
      show({ section: orbit });
      expect(screen.getAllByRole("button", { name: /^Go to viewpoint/ })).toHaveLength(3);
      cleanup();
      show({ section: hero });
      expect(screen.queryByRole("slider", { name: "Scroll position" })).toBeNull();
    });

    it("scrolls the preview to a marker and selects it", () => {
      const onSelectViewpoint = vi.fn();
      const { fromPreview, sent } = show({ section: orbit, onSelectViewpoint });
      fromPreview({ type: "ready" });
      fireEvent.click(screen.getByRole("button", { name: "Go to viewpoint 2: Camera" }));
      expect(onSelectViewpoint).toHaveBeenCalledWith(1);
      expect(sent().at(-1)).toEqual({ type: "scrollTo", sectionId: "orbit", progress: 0.5 });
    });

    it("follows the preview's scroll report for the selected section only", () => {
      const { fromPreview, thumb } = show({ section: orbit });
      expect(thumb().getAttribute("aria-valuenow")).toBe("0");
      fromPreview({ type: "scroll", sectionId: "hero", progress: 0.9 });
      expect(thumb().getAttribute("aria-valuenow")).toBe("0");
      fromPreview({ type: "scroll", sectionId: "orbit", progress: 0.5 });
      expect(thumb().getAttribute("aria-valuenow")).toBe("0.5");
      expect(screen.getByText(/50% · paused at viewpoint 2/)).toBeTruthy();
      fromPreview({ type: "scroll", sectionId: "orbit", progress: 0.25 });
      expect(screen.getByText("25%")).toBeTruthy();
    });

    it("scrolls the preview when the slider moves", () => {
      const { fromPreview, sent, thumb } = show({ section: orbit });
      fromPreview({ type: "ready" });
      fireEvent.keyDown(thumb(), { key: "End" });
      expect(sent().at(-1)).toEqual({ type: "scrollTo", sectionId: "orbit", progress: 1 });
    });

    it("scrolls to a viewpoint selected from elsewhere", () => {
      const { fromPreview, sent, view } = show({ section: orbit });
      fromPreview({ type: "ready" });
      view.rerender(
        <PreviewPane
          doc={doc}
          title="Blank / home · draft"
          pageId={doc.pages[0]!.id}
          section={orbit}
          viewpoint={2}
          onSelect={() => {}}
          onSelectViewpoint={() => {}}
          previewOrigin={ORIGIN}
        />,
      );
      expect(sent().at(-1)).toEqual({ type: "scrollTo", sectionId: "orbit", progress: 1 });
    });
  });
});
