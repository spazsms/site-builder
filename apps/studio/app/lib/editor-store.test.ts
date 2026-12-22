// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { canvasSite } from "../../../../packages/schema/testing/canvas";
import demo from "../../../../templates/demo.json";
import { useEditor } from "./editor-store";
import type { SiteDocument } from "@site-builder/schema";

const doc = demo as unknown as SiteDocument;
const state = () => useEditor.getState();
const history = () => useEditor.temporal.getState();
const sectionIds = () => state().doc!.pages[0]!.sections.map((s) => s.id);
const rename = (name: string) =>
  state().edit((d) => {
    d.site.name = name;
  });

beforeEach(() => {
  state().setRole("owner");
  state().open(doc);
});
afterEach(cleanup);

describe("editor store", () => {
  it("opens a document with the first page selected and no history", () => {
    expect(state().doc).toEqual(doc);
    expect(state().selection).toEqual({
      pageId: doc.pages[0]!.id,
      modalId: null,
      sectionId: null,
      viewpoint: null,
      shapeId: null,
      itemId: null,
    });
    expect(history().pastStates).toHaveLength(0);
    expect(history().futureStates).toHaveLength(0);
  });

  it("undoes and redoes edits in order", () => {
    rename("One");
    rename("Two");
    state().undo();
    expect(state().doc!.site.name).toBe("One");
    state().undo();
    expect(state().doc!.site.name).toBe(doc.site.name);
    state().redo();
    state().redo();
    expect(state().doc!.site.name).toBe("Two");
  });

  it("merges edits of one group into one undo step, and keeps other groups apart", () => {
    const type = (name: string, group?: string) =>
      state().edit((d) => {
        d.site.name = name;
      }, group);
    type("A", "name");
    type("Ab", "name");
    type("Abc", "name");
    expect(history().pastStates).toHaveLength(1);
    type("Other", "tagline");
    type("Plain");
    expect(history().pastStates).toHaveLength(3);
    state().undo();
    state().undo();
    expect(state().doc!.site.name).toBe("Abc");
    state().undo();
    expect(state().doc!.site.name).toBe(doc.site.name);
  });

  it("does not merge a group edit made after an undo, or after a pause", () => {
    const type = (name: string) =>
      state().edit((d) => {
        d.site.name = name;
      }, "name");
    type("A");
    state().undo();
    type("B");
    expect(history().pastStates).toHaveLength(1);
    vi.useFakeTimers();
    vi.setSystemTime(Date.now() + 5000);
    type("C");
    vi.useRealTimers();
    expect(history().pastStates).toHaveLength(2);
  });

  it("drops the redo steps when a new edit follows an undo", () => {
    rename("One");
    state().undo();
    rename("Other");
    expect(history().futureStates).toHaveLength(0);
    state().redo();
    expect(state().doc!.site.name).toBe("Other");
  });

  it("does not touch the document it was given", () => {
    rename("Changed");
    expect(doc.site.name).toBe("Kestrel");
  });

  it("starts a fresh history when another document is opened", () => {
    rename("One");
    state().open(doc);
    expect(history().pastStates).toHaveLength(0);
    state().undo();
    expect(state().doc).toEqual(doc);
  });

  it("keeps selection out of the history", () => {
    state().selectSection("hero");
    state().selectViewpoint(2);
    state().selectSection(null);
    expect(history().pastStates).toHaveLength(0);
  });

  it("selects one thing at a time and ignores what does not exist", () => {
    state().selectSection("hero");
    expect(state().selection).toMatchObject({ sectionId: "hero", viewpoint: null });
    state().selectViewpoint(1);
    expect(state().selection.viewpoint).toBe(1);
    state().selectSection("nope");
    expect(state().selection).toMatchObject({ sectionId: "hero", viewpoint: 1 });
    state().selectSection("nav");
    expect(state().selection).toMatchObject({ sectionId: "nav", viewpoint: null });
    state().selectViewpoint(-1);
    state().selectViewpoint(1.5);
    expect(state().selection.viewpoint).toBeNull();
    state().selectSection(null);
    state().selectViewpoint(0);
    expect(state().selection.viewpoint).toBeNull();
  });

  it("selecting a page clears the section, and an unknown page is ignored", () => {
    state().selectSection("hero");
    state().selectPage("nope");
    expect(state().selection.sectionId).toBe("hero");
    state().selectPage(doc.pages[1]!.id);
    expect(state().selection).toEqual({
      pageId: doc.pages[1]!.id,
      modalId: null,
      sectionId: null,
      viewpoint: null,
      shapeId: null,
      itemId: null,
    });
  });

  it("clears a selection whose section an edit, undo or redo removed", () => {
    state().edit((d) => {
      d.pages[0]!.sections.push({ id: "added", type: "content.cta", props: {} });
    });
    state().selectSection("added");
    state().selectViewpoint(0);
    state().undo();
    expect(sectionIds()).not.toContain("added");
    expect(state().selection).toMatchObject({ sectionId: null, viewpoint: null });

    state().redo();
    state().selectSection("added");
    state().edit((d) => {
      d.pages[0]!.sections.pop();
    });
    expect(state().selection.sectionId).toBeNull();
  });

  it("falls back to the first page when the selected page is deleted", () => {
    state().selectPage(doc.pages[1]!.id);
    state().edit((d) => {
      d.pages.splice(1, 1);
    });
    expect(state().selection.pageId).toBe(doc.pages[0]!.id);
  });

  it("shows one selection to every subscriber", () => {
    const tree = renderHook(() => useEditor((s) => s.selection.sectionId));
    const inspector = renderHook(() => useEditor((s) => s.selection.sectionId));
    act(() => state().selectSection("hero"));
    expect([tree.result.current, inspector.result.current]).toEqual(["hero", "hero"]);
  });
});

describe("editor store roles", () => {
  const changes = {
    edit: () => state().edit((d) => void (d.site.name = "X"), undefined, "edit"),
    structure: () => state().edit((d) => void d.pages[0]!.sections.pop(), undefined, "structure"),
    media: () => state().edit((d) => void (d.site.name = "M"), undefined, "media"),
    site: () => state().edit((d) => void (d.theme.radius = 0), undefined, "site"),
  };

  it.each([
    ["owner", ["edit", "structure", "media", "site"]],
    ["admin", ["edit", "structure", "media", "site"]],
    ["editor", ["edit", "structure", "media"]],
    ["viewer", []],
  ] as const)("%s changes the document only as the matrix allows", (role, allowed) => {
    state().setRole(role);
    for (const [permission, change] of Object.entries(changes)) {
      state().open(doc);
      change();
      const changed = state().doc !== doc && state().doc !== null;
      expect(changed, `${role} ${permission}`).toBe(
        (allowed as readonly string[]).includes(permission),
      );
    }
  });

  it("refuses every edit, undo and redo with no role, and leaves no history", () => {
    state().setRole(null);
    rename("Nope");
    state().undo();
    state().redo();
    expect(state().doc).toBe(doc);
    expect(history().pastStates).toHaveLength(0);
  });

  it("stops a viewer undoing history made while the role was higher", () => {
    rename("Mine");
    state().setRole("viewer");
    state().undo();
    expect(state().doc!.site.name).toBe("Mine");
  });
});

describe("the selected shape", () => {
  const site = canvasSite();
  const firstShape = () => site.pages[0]!.canvas!.shapes[0]!.id;
  beforeEach(() => {
    state().setRole("owner");
    state().open(site);
  });

  it("selects a shape of the open page, and nothing else", () => {
    state().selectShape(firstShape());
    expect(state().selection.shapeId).toBe(firstShape());
    state().selectShape("not-a-shape");
    expect(state().selection.shapeId).toBe(firstShape());
    state().selectShape(null);
    expect(state().selection.shapeId).toBeNull();
  });

  it("is not a step of the history, and goes when its shape does", () => {
    state().selectShape(firstShape());
    expect(history().pastStates).toHaveLength(0);
    state().edit((d) => {
      d.pages[0]!.canvas!.shapes.shift();
    });
    expect(state().selection.shapeId).toBeNull();
    state().undo();
    expect(state().selection.shapeId).toBeNull();
  });

  it("forgets the shape when another page is opened", () => {
    state().selectShape(firstShape());
    state().selectPage(site.pages[0]!.id);
    expect(state().selection.shapeId).toBeNull();
  });
});

describe("the selected item", () => {
  const site = canvasSite();
  const holder = () => site.pages[0]!.canvas!.shapes[0]!;
  beforeEach(() => {
    state().setRole("owner");
    state().open(site);
  });

  it("selects an item with its shape, and only one that exists", () => {
    const item = holder().items[0]!;
    state().selectItem(holder().id, item.id);
    expect(state().selection).toMatchObject({ shapeId: holder().id, itemId: item.id });
    state().selectItem(holder().id, "not-an-item");
    expect(state().selection.itemId).toBe(item.id);
  });

  it("lets go of the item when another shape is selected, or the shape is selected again", () => {
    state().selectItem(holder().id, holder().items[0]!.id);
    state().selectShape(holder().id);
    expect(state().selection).toMatchObject({ shapeId: holder().id, itemId: null });
  });

  it("goes when its item does, and the shape stays", () => {
    state().selectItem(holder().id, holder().items[0]!.id);
    state().edit((d) => {
      d.pages[0]!.canvas!.shapes[0]!.items.shift();
    });
    expect(state().selection).toMatchObject({ shapeId: holder().id, itemId: null });
  });
});
