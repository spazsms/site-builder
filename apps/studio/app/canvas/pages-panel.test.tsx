import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { canvasSite, shape } from "../../../../packages/schema/testing/canvas";
import { PagesPanel } from "./pages-panel";

afterEach(cleanup);

describe("the pages panel", () => {
  it("marks a shape drawn off the page as a draft, and says whether each one is pinned", () => {
    const doc = canvasSite();
    const frame = doc.pages[0]!.canvas!;
    frame.shapes = [
      shape("on", [], { name: "On the page", x: 24, y: 24 }),
      shape("off", [], { name: "Beside the page", x: 1600, y: 24, pinned: false }),
    ];
    render(
      <PagesPanel doc={doc} pageId={doc.pages[0]!.id} frame={frame} onSelectPage={() => {}} />,
    );
    const rows = screen.getAllByRole("listitem");
    const on = rows.find((row) => within(row).queryByText("On the page"))!;
    const off = rows.find((row) => within(row).queryByText("Beside the page"))!;
    expect(within(on).queryByText("Draft")).toBeNull();
    expect(within(on).getByRole("img", { name: "Pinned to the page" })).toBeTruthy();
    expect(within(off).getByText("Draft")).toBeTruthy();
    expect(within(off).getByRole("img", { name: "Floats over the page" })).toBeTruthy();
  });

  it("says so when the page is empty, and opens another page when it is chosen", () => {
    const doc = canvasSite();
    doc.pages[0]!.canvas!.shapes = [];
    const onSelectPage = vi.fn();
    render(
      <PagesPanel
        doc={doc}
        pageId="not-open"
        frame={doc.pages[0]!.canvas!}
        onSelectPage={onSelectPage}
      />,
    );
    expect(screen.getByText("Nothing here yet.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Home/ }));
    expect(onSelectPage).toHaveBeenCalledWith(doc.pages[0]!.id);
  });
});
