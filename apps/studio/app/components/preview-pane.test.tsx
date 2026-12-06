import type { SiteDocument } from "@site-builder/schema";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import blank from "../../../../templates/blank.json";
import { PreviewPane } from "./preview-pane";

const ORIGIN = "http://localhost:3000";
const doc = blank as unknown as SiteDocument;

/** Mounts the pane and records what it posts to the preview iframe. */
function show(onSelect: (id: string | null) => void = () => {}) {
  const view = render(
    <PreviewPane
      doc={doc}
      title="Blank / home · draft"
      sectionId={null}
      onSelect={onSelect}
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
  return { view, frame, fromPreview, sent };
}

afterEach(cleanup);

describe("PreviewPane", () => {
  it("answers ready with the document, the flags and the selection", () => {
    const { fromPreview, sent } = show();
    expect(sent()).toEqual([]);
    fromPreview({ type: "ready" });
    expect(sent().map((message) => message.type)).toEqual(["doc", "flags", "select"]);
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
    const { fromPreview } = show(onSelect);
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
});
