import { blocks } from "@site-builder/blocks";
import type { SiteDocument } from "@site-builder/schema";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import demo from "../../../../templates/demo.json";
import { StructurePane } from "./structure-pane";

const doc = demo as unknown as SiteDocument;
const home = doc.pages[0]!;
const orbit = home.sections.find((s) => s.type === "scene.orbit")!;

function show(props: Partial<Parameters<typeof StructurePane>[0]> = {}) {
  const on = {
    onSelectPage: vi.fn(),
    onSelectSection: vi.fn(),
    onSelectViewpoint: vi.fn(),
    onAddPage: vi.fn(),
    onUpdatePage: vi.fn(),
    onRemovePage: vi.fn(),
    onAddSection: vi.fn(),
    onMoveSection: vi.fn(),
    onDuplicateSection: vi.fn(),
    onRemoveSection: vi.fn(),
  };
  render(
    <StructurePane
      doc={doc}
      pageId={home.id}
      sectionId={null}
      viewpoint={null}
      {...on}
      {...props}
    />,
  );
  return on;
}

afterEach(cleanup);

describe("StructurePane", () => {
  it("lists the pages and the sections of the selected page", () => {
    show();
    const pages = within(screen.getByRole("region", { name: "Pages" }));
    expect(pages.getAllByRole("listitem")).toHaveLength(doc.pages.length);
    expect(pages.getByRole("button", { name: /Kestrel specs/ })).toBeDefined();
    const sections = within(screen.getByRole("region", { name: /Sections on/ }));
    expect(sections.getAllByRole("listitem")).toHaveLength(home.sections.length);
  });

  it("selects pages and sections", () => {
    const on = show();
    fireEvent.click(screen.getByRole("button", { name: /Kestrel specs/ }));
    expect(on.onSelectPage).toHaveBeenCalledWith("specs");
    fireEvent.click(screen.getByRole("button", { name: "Orbit showcase" }));
    expect(on.onSelectSection).toHaveBeenCalledWith(orbit.id);
  });

  it("expands only the selected scene section to its viewpoints", () => {
    const on = show({ sectionId: orbit.id, viewpoint: 1 });
    const stations = (orbit.props["stations"] as unknown[]).length;
    const tree = within(screen.getByRole("region", { name: /Sections on/ }));
    expect(tree.getAllByRole("button", { name: /^\d+\. / })).toHaveLength(stations);
    const second = tree.getByRole("button", { name: /^2\. / });
    expect(second.getAttribute("aria-current")).toBe("true");
    fireEvent.click(tree.getByRole("button", { name: /^3\. / }));
    expect(on.onSelectViewpoint).toHaveBeenCalledWith(2);
  });

  it("refuses a duplicate or malformed path and accepts a new one", () => {
    const on = show();
    fireEvent.click(screen.getByRole("button", { name: "Add page" }));
    const dialog = within(screen.getByRole("dialog"));
    fireEvent.change(dialog.getByLabelText("Name"), { target: { value: "Pricing" } });
    fireEvent.change(dialog.getByLabelText("Path"), { target: { value: "/specs" } });
    fireEvent.click(dialog.getByRole("button", { name: "Add page" }));
    expect(on.onAddPage).not.toHaveBeenCalled();
    expect(dialog.getByText(/already uses/)).toBeDefined();
    expect(dialog.getByLabelText("Path").getAttribute("aria-invalid")).toBe("true");

    fireEvent.change(dialog.getByLabelText("Path"), { target: { value: "Pricing" } });
    fireEvent.click(dialog.getByRole("button", { name: "Add page" }));
    expect(on.onAddPage).not.toHaveBeenCalled();

    fireEvent.change(dialog.getByLabelText("Path"), { target: { value: "/pricing" } });
    fireEvent.click(dialog.getByRole("button", { name: "Add page" }));
    expect(on.onAddPage).toHaveBeenCalledWith({ name: "Pricing", path: "/pricing" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("renames the selected page, keeping its own path valid", () => {
    const on = show();
    fireEvent.click(screen.getByRole("button", { name: "Rename Kestrel" }));
    const dialog = within(screen.getByRole("dialog"));
    fireEvent.change(dialog.getByLabelText("Name"), { target: { value: "Start" } });
    fireEvent.click(dialog.getByRole("button", { name: "Save" }));
    expect(on.onUpdatePage).toHaveBeenCalledWith(home.id, { name: "Start", path: "/" });
  });

  it("deletes the selected page, but never the last one", () => {
    const on = show();
    fireEvent.click(screen.getByRole("button", { name: "Delete Kestrel" }));
    expect(on.onRemovePage).toHaveBeenCalledWith(home.id);
    cleanup();
    show({ doc: { ...doc, pages: [home] } });
    expect(screen.getByRole("button", { name: "Delete Kestrel" })).toHaveProperty("disabled", true);
  });

  it("adds a section of the chosen block type from the picker", () => {
    const on = show();
    fireEvent.click(screen.getByRole("button", { name: /Add section/ }));
    const picker = within(screen.getByRole("dialog"));
    expect(picker.getAllByRole("button")).toHaveLength(blocks.length + 1); // + close
    fireEvent.click(picker.getByRole("button", { name: /Orbit showcase/ }));
    expect(on.onAddSection).toHaveBeenCalledWith("scene.orbit");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("gives every section a labelled drag handle and the selected one duplicate and delete", () => {
    const on = show({ sectionId: orbit.id });
    expect(screen.getAllByRole("button", { name: /^Reorder / })).toHaveLength(home.sections.length);
    expect(screen.getAllByRole("button", { name: /^(Duplicate|Delete) (?!Kestrel)/ })).toHaveLength(
      2,
    );
    fireEvent.click(screen.getByRole("button", { name: "Duplicate Orbit showcase" }));
    expect(on.onDuplicateSection).toHaveBeenCalledWith(orbit.id);
    fireEvent.click(screen.getByRole("button", { name: "Delete Orbit showcase" }));
    expect(on.onRemoveSection).toHaveBeenCalledWith(orbit.id);
  });

  it("disables every structure control for a role that may not change the structure", () => {
    const on = show({ sectionId: orbit.id, readOnly: true });
    const controls = [
      "Add page",
      /^Rename /,
      /^Delete /,
      "Add section",
      /^Reorder /,
      "Duplicate Orbit showcase",
    ];
    for (const name of controls) {
      for (const button of screen.getAllByRole("button", { name })) {
        expect(button.matches(":disabled"), String(name)).toBe(true);
        fireEvent.click(button);
      }
    }
    // Selecting stays possible: a viewer can still look at any section.
    fireEvent.click(screen.getByRole("button", { name: "Orbit showcase" }));
    expect(on.onSelectSection).toHaveBeenCalled();
    expect(on.onAddPage).not.toHaveBeenCalled();
    expect(on.onRemoveSection).not.toHaveBeenCalled();
    expect(on.onDuplicateSection).not.toHaveBeenCalled();
    expect(on.onAddSection).not.toHaveBeenCalled();
  });
});
