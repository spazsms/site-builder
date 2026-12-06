import type { Section, SiteDocument } from "@site-builder/schema";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import blank from "../../../../templates/blank.json";
import { createRef } from "react";
import { PreviewPane, type PreviewHandle } from "./preview-pane";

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
  handle,
  onAddFromCamera,
}: {
  section?: Section | null;
  viewpoint?: number | null;
  onSelect?: (id: string | null) => void;
  onSelectViewpoint?: (index: number) => void;
  handle?: React.Ref<PreviewHandle>;
  onAddFromCamera?: React.ComponentProps<typeof PreviewPane>["onAddFromCamera"];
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
      handle={handle}
      onAddFromCamera={onAddFromCamera}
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

  describe("orbit mode", () => {
    it("is offered for a scene block only, and tells the preview when it is switched", () => {
      const none = show({ section: hero });
      expect(screen.queryByRole("button", { name: "Orbit mode" })).toBeNull();
      none.view.unmount();

      const { fromPreview, sent } = show({ section: orbit });
      fromPreview({ type: "ready" });
      fireEvent.click(screen.getByRole("button", { name: "Orbit mode" }));
      expect(sent().at(-1)).toEqual({ type: "orbit", sectionId: "orbit" });
      fireEvent.click(screen.getByRole("button", { name: "Orbit mode" }));
      expect(sent().at(-1)).toEqual({ type: "orbit", sectionId: null });
    });

    it("offers an Add button per kind of block, and hands it the preview's camera", async () => {
      const onAddFromCamera = vi.fn();
      const journey: Section = { id: "journey", type: "scene.journey", props: {} };
      const { fromPreview, sent } = show({ section: journey, onAddFromCamera });
      fromPreview({ type: "ready" });
      expect(screen.queryByRole("button", { name: "Add viewpoint" })).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Add milestone" }));
      expect(sent().at(-1)).toEqual({ type: "capture", sectionId: "journey" });
      const camera = {
        az: 0,
        polar: 80,
        radius: 7,
        target: [0, 0, 0],
        position: [1, 2, 3],
        u: 0.4,
      };
      fromPreview({ type: "camera", sectionId: "journey", camera });
      await act(async () => {});
      expect(onAddFromCamera).toHaveBeenCalledWith("milestone", camera);
      expect(screen.getByRole("button", { name: "Add route point" })).toBeTruthy();
    });

    it("captures the camera by asking the preview, and gives up if it never answers", async () => {
      const handle = createRef<PreviewHandle>();
      const { fromPreview, sent } = show({ section: orbit, handle });
      fromPreview({ type: "ready" });
      const camera = {
        az: 12,
        polar: 96,
        radius: 5.4,
        target: [0, -0.2, 0.4],
        position: [1, 2, 3],
        u: 0.4,
      };
      let result: unknown;
      act(() => {
        void handle.current!.captureCamera().then((value) => (result = value));
      });
      expect(sent().at(-1)).toEqual({ type: "capture", sectionId: "orbit" });
      fromPreview({ type: "camera", sectionId: "orbit", camera });
      await act(async () => {});
      expect(result).toEqual(camera);

      vi.useFakeTimers();
      let late: unknown = "pending";
      act(() => {
        void handle.current!.captureCamera().then((value) => (late = value));
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2000);
      });
      vi.useRealTimers();
      expect(late).toBeNull();
    });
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
