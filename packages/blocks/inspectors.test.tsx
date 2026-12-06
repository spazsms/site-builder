// @vitest-environment jsdom
import { describeSchema, FieldForm, type FieldNode } from "@site-builder/editor-kit";
import { migrate } from "@site-builder/schema";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import demo from "../../templates/demo.json";
import { blockInspectors, blocks } from "./index";

afterEach(cleanup);

// Radix Slider measures its thumb with ResizeObserver, which jsdom lacks.
beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

/** Every named field under a node, list entries and tuple slots left out (they take the list's name). */
function named(node: FieldNode): FieldNode[] {
  if (node.type === "group") return node.children.flatMap((child) => [child, ...named(child)]);
  if (node.type === "list") return named(node.item);
  return [];
}

const demoSections = migrate(demo).pages.flatMap((page) => page.sections);

describe.each(blocks.map((block) => block.type))("inspector of %s", (type) => {
  const block = blocks.find((candidate) => candidate.type === type)!;
  const inspector = blockInspectors[type]!;
  const root = describeSchema(block.schema, inspector.fields);
  const fields = named(root);

  it("has a control for every field", () => {
    const missing = fields.filter((field) => field.type === "unsupported").map((f) => f.id);
    expect(missing).toEqual([]);
  });

  it("names every field and points only at fields that exist", () => {
    const unnamed = fields
      .filter((field) => !/^\d+$/.test(field.key) && !inspector.fields[field.id]?.label)
      .map((field) => field.id);
    expect(unnamed).toEqual([]);
    const ids = new Set(fields.map((field) => field.id));
    const stray = Object.keys(inspector.fields).filter((path) => !ids.has(path));
    expect(stray).toEqual([]);
  });

  it("renders a labelled control for every field, with no raw schema or error", () => {
    const sections = [
      ...demoSections.filter((section) => section.type === type).map((s) => s.props),
      block.schema.parse({}),
    ];
    for (const props of sections) {
      const { container, unmount } = render(
        <FieldForm
          schema={block.schema}
          value={props}
          hints={inspector.fields}
          onChange={() => {}}
        />,
      );
      for (const tab of screen.getAllByRole("tab")) {
        fireEvent.mouseDown(tab);
        const text = container.textContent ?? "";
        expect(text).not.toMatch(/[{}[\]]|undefined|NaN|no control/);
        expect(container.querySelector("[aria-invalid=true]")).toBeNull();
        const controls = container.querySelectorAll<HTMLElement>(
          "input, textarea, button[role=switch], button[role=combobox], [role=slider], [role=group]",
        );
        for (const control of controls) {
          const named =
            control.getAttribute("aria-label") ||
            (control as HTMLInputElement).labels?.length ||
            control.textContent;
          expect(named, control.outerHTML).toBeTruthy();
        }
      }
      unmount();
    }
  });
});
