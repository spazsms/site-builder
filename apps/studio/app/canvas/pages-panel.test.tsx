import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { canvasSite, shape } from "../../../../packages/schema/testing/canvas";
import { PagesPanel } from "./pages-panel";

afterEach(cleanup);

const show = (doc = canvasSite(), more: Partial<Parameters<typeof PagesPanel>[0]> = {}) =>
  render(
    <PagesPanel
      doc={doc}
      pageId={doc.pages[0]!.id}
      frame={doc.pages[0]!.canvas!}
      selectedId={null}
      selectedItemId={null}
      readOnly={false}
      onSelectPage={() => {}}
      onSelectShape={() => {}}
      onSelectItem={() => {}}
      onTogglePin={() => {}}
      onReorder={() => {}}
      {...more}
    />,
  );

describe("the pages panel", () => {
  it("marks a shape drawn off the page as a draft, and says whether each one is pinned", () => {
    const doc = canvasSite();
    doc.pages[0]!.canvas!.shapes = [
      shape("on", [], { name: "On the page", x: 24, y: 24 }),
      shape("float", [], { name: "Floating one", x: 24, y: 24, pinned: false }),
      shape("off", [], { name: "Beside the page", x: 1600, y: 24 }),
    ];
    show(doc);
    const row = (name: string) => screen.getByText(name).closest("li")!;
    expect(within(row("On the page")).queryByText("Draft")).toBeNull();
    expect(
      within(row("On the page")).getByRole("button", {
        name: "On the page is pinned. Make it float.",
      }),
    ).toBeTruthy();
    expect(
      within(row("Floating one")).getByRole("button", {
        name: "Floating one floats. Pin it to the page.",
      }),
    ).toBeTruthy();
    // A draft is not on the site, so there is nothing to pin.
    expect(within(row("Beside the page")).getByText("Draft")).toBeTruthy();
    expect(within(row("Beside the page")).queryByRole("button", { name: /pin|float/i })).toBeNull();
  });

  it("says so when the page is empty, and opens another page when it is chosen", () => {
    const doc = canvasSite();
    doc.pages[0]!.canvas!.shapes = [];
    const onSelectPage = vi.fn();
    show(doc, { pageId: "not-open", onSelectPage });
    expect(screen.getByText("Nothing here yet.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Home/ }));
    expect(onSelectPage).toHaveBeenCalledWith(doc.pages[0]!.id);
  });

  it("selects a shape, and pins or floats it", () => {
    const doc = canvasSite();
    doc.pages[0]!.canvas!.shapes = [shape("one", [], { name: "One" })];
    const onSelectShape = vi.fn();
    const onTogglePin = vi.fn();
    show(doc, { onSelectShape, onTogglePin, selectedId: "one" });
    const one = screen.getByRole("button", { name: "One", pressed: true });
    fireEvent.click(one);
    expect(onSelectShape).toHaveBeenCalledWith("one");
    fireEvent.click(screen.getByRole("button", { name: "One is pinned. Make it float." }));
    expect(onTogglePin).toHaveBeenCalledWith("one");
  });

  it("does not let a viewer reorder or pin", () => {
    const doc = canvasSite();
    doc.pages[0]!.canvas!.shapes = [shape("one", [], { name: "One" })];
    show(doc, { readOnly: true });
    expect(screen.queryByRole("button", { name: "Reorder One" })).toBeNull();
    expect(
      screen
        .getByRole("button", { name: "One is pinned. Make it float." })
        .hasAttribute("disabled"),
    ).toBe(true);
    // Selecting is allowed: a viewer can look at a shape.
    expect(screen.getByRole("button", { name: "One" }).hasAttribute("disabled")).toBe(false);
  });
});

describe("what is in the selected shape", () => {
  it("lists its items under it, picks one, and lists nothing under the others", () => {
    const doc = canvasSite();
    const [first, second] = doc.pages[0]!.canvas!.shapes;
    const onSelectItem = vi.fn();
    show(doc, { selectedId: first!.id, selectedItemId: first!.items[0]!.id, onSelectItem });
    const inside = screen.getByRole("list", { name: `In ${first!.name}` });
    const rows = within(inside).getAllByRole("button");
    expect(rows).toHaveLength(first!.items.length);
    expect(rows[0]!.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(rows[1] ?? rows[0]!);
    expect(onSelectItem).toHaveBeenCalledWith(first!.id, (first!.items[1] ?? first!.items[0]!).id);
    expect(screen.queryByRole("list", { name: `In ${second!.name}` })).toBeNull();
  });
});
