// @vitest-environment jsdom
import { canvasSite } from "@site-builder/schema/testing/canvas";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CanvasPreview } from "./canvas-preview";

const ORIGIN = "http://localhost:3000";
const doc = canvasSite();

afterEach(cleanup);

function open(onOpenChange = vi.fn()) {
  render(
    <CanvasPreview
      open
      onOpenChange={onOpenChange}
      doc={doc}
      pageId="home"
      previewOrigin={ORIGIN}
    />,
  );
  const frame = screen.getByTitle<HTMLIFrameElement>("Site preview");
  const post = vi.spyOn(frame.contentWindow!, "postMessage");
  const fromFrame = (message: unknown) =>
    fireEvent(
      window,
      new MessageEvent("message", {
        data: { channel: "site-builder", message },
        origin: ORIGIN,
        source: frame.contentWindow,
      }),
    );
  const sent = () =>
    post.mock.calls.map(([envelope]) => (envelope as { message: unknown }).message);
  return { frame, fromFrame, sent, onOpenChange };
}

describe("CanvasPreview", () => {
  it("answers the frame's ready with the document, the page, the flags and play mode", () => {
    const { fromFrame, sent } = open();
    expect(sent()).toEqual([]);
    fromFrame({ type: "ready" });
    expect(sent()).toEqual([
      { type: "doc", doc },
      { type: "page", pageId: "home" },
      { type: "flags", reducedMotion: false, noWebgl: false },
      { type: "select", sectionId: null },
      { type: "play", on: true },
    ]);
  });

  it("sends the flags again when Reduced motion or No WebGL is pressed", () => {
    const { fromFrame, sent } = open();
    fromFrame({ type: "ready" });
    fireEvent.click(screen.getByRole("button", { name: "Reduced motion" }));
    fireEvent.click(screen.getByRole("button", { name: "No WebGL" }));
    expect(sent().slice(-2)).toEqual([
      { type: "flags", reducedMotion: true, noWebgl: false },
      { type: "flags", reducedMotion: true, noWebgl: true },
    ]);
  });

  it("draws the frame at the width of the chosen device", () => {
    const { frame } = open();
    expect(frame.style.maxWidth).toBe("1280px");
    fireEvent.click(screen.getByRole("radio", { name: "Tablet" }));
    expect(frame.style.maxWidth).toBe("768px");
    fireEvent.click(screen.getByRole("radio", { name: "Phone" }));
    expect(frame.style.maxWidth).toBe("390px");
  });

  it("goes back to editing from the button and from Escape", () => {
    const { onOpenChange } = open();
    fireEvent.click(screen.getByRole("button", { name: "Back to editing" }));
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(onOpenChange).toHaveBeenCalledTimes(2);
  });

  it("ignores a message from another origin", () => {
    const { frame, sent } = open();
    fireEvent(
      window,
      new MessageEvent("message", {
        data: { channel: "site-builder", message: { type: "ready" } },
        origin: "http://evil.example",
        source: frame.contentWindow,
      }),
    );
    expect(sent()).toEqual([]);
  });
});
