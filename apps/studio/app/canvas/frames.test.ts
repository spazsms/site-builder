// @vitest-environment jsdom
import type { SiteDocument } from "@site-builder/schema";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buttonItem, canvasSite, shape } from "../../../../packages/schema/testing/canvas";
import { useEditor } from "../lib/editor-store";
import {
  addCanvasPage,
  addModal,
  defaultName,
  freePath,
  itemsOpening,
  openedBy,
  removeCanvasPage,
  removeModal,
  resizeFrame,
} from "./frames";

const state = () => useEditor.getState();
const buttonAction = (doc: SiteDocument, id: string) => {
  const item = [
    ...doc.pages.flatMap((p) => p.canvas?.shapes ?? []),
    ...doc.modals.flatMap((m) => m.frame.shapes),
  ]
    .flatMap((s) => s.items)
    .find((candidate) => candidate.id === id);
  return item && "action" in item ? item.action : undefined;
};

/** The fixture, with a second page whose button opens the modal and a third page that a button leads to. */
function site(): SiteDocument {
  const doc = canvasSite();
  addCanvasPage(doc, { id: "page_about", name: "About", path: "/about" });
  doc.pages[1]!.canvas!.shapes.push(
    shape("card", [buttonItem("again", { type: "modal", modalId: "preorder" })]),
  );
  doc.pages[0]!.canvas!.shapes.push(
    shape("links", [buttonItem("home-link", { type: "page", pageId: "page_about" })], { y: 1000 }),
  );
  return doc;
}

beforeEach(() => {
  state().setRole("owner");
  state().open(site());
});
afterEach(() => state().open(site()));

describe("deleting a modal or page", () => {
  it("sets every action that opened the modal to none, in the same step", () => {
    state().edit((doc) => removeModal(doc, "preorder"), undefined, "structure");
    const doc = state().doc!;
    expect(doc.modals).toHaveLength(0);
    expect(buttonAction(doc, "order")).toEqual({ type: "none" });
    expect(buttonAction(doc, "again")).toEqual({ type: "none" });
    // Other actions keep what they did.
    expect(buttonAction(doc, "home-link")).toEqual({ type: "page", pageId: "page_about" });
  });

  it("is one undo step: undoing brings the modal and its buttons back", () => {
    state().selectModal("preorder");
    state().edit((doc) => removeModal(doc, "preorder"), undefined, "structure");
    expect(state().selection.modalId).toBeNull();
    state().undo();
    const doc = state().doc!;
    expect(doc.modals.map((m) => m.id)).toEqual(["preorder"]);
    expect(doc.modals[0]!.frame.shapes[0]!.items.map((i) => i.id)).toContain("email");
    expect(buttonAction(doc, "order")).toEqual({ type: "modal", modalId: "preorder" });
    expect(buttonAction(doc, "again")).toEqual({ type: "modal", modalId: "preorder" });
  });

  it("does the same for a page, which then is no longer the open one", () => {
    state().selectPage("page_about");
    state().edit((doc) => removeCanvasPage(doc, "page_about"), undefined, "structure");
    expect(state().doc!.pages.map((p) => p.id)).toEqual(["home"]);
    expect(buttonAction(state().doc!, "home-link")).toEqual({ type: "none" });
    expect(state().selection.pageId).toBe("home");
    state().undo();
    expect(state().doc!.pages.map((p) => p.id)).toEqual(["home", "page_about"]);
    expect(buttonAction(state().doc!, "home-link")).toEqual({ type: "page", pageId: "page_about" });
  });

  it("never deletes the home page, nor the only page", () => {
    const doc = site();
    removeCanvasPage(doc, "home");
    expect(doc.pages.map((p) => p.id)).toEqual(["home", "page_about"]);
    const single = canvasSite();
    removeCanvasPage(single, "home");
    expect(single.pages).toHaveLength(1);
  });

  it("is refused for a viewer", () => {
    state().setRole("viewer");
    const open = state().doc;
    state().edit((doc) => removeModal(doc, "preorder"), undefined, "structure");
    expect(state().doc).toBe(open);
  });
});

describe("adding", () => {
  it("makes a modal 480 by 360, or the size of a template, and a page 960 by 1200", () => {
    const doc = site();
    addModal(doc, { id: "m-1", name: "Plain" });
    addModal(doc, { id: "m-2", name: "Form", size: { name: "Form", w: 480, h: 528 } });
    addCanvasPage(doc, { id: "page_x", name: "X", path: "/x" });
    expect(doc.modals.slice(-2).map((m) => [m.frame.w, m.frame.h])).toEqual([
      [480, 360],
      [480, 528],
    ]);
    expect(doc.pages.at(-1)!.canvas).toEqual({ w: 960, h: 1200, shapes: [] });
  });

  it("offers a name and a free path", () => {
    const doc = site();
    expect(defaultName(doc, "modal")).toBe("Modal 2");
    expect(defaultName(doc, "page")).toBe("Page 3");
    expect(freePath(doc, "About")).toBe("/about-2");
    expect(freePath(doc, "Our  story!")).toBe("/our-story");
    expect(freePath(doc, "???")).toBe("/page");
  });
});

describe("what opens a modal", () => {
  it("lists the items and says so in a sentence", () => {
    const doc = site();
    expect(itemsOpening(doc, { modalId: "preorder" }).map((i) => i.id)).toEqual(["order", "again"]);
    expect(openedBy(doc, "preorder")).toBe("Opened by 2 items");
    removeModal(doc, "preorder");
    addModal(doc, { id: "alone", name: "Alone" });
    expect(openedBy(doc, "alone")).toBe("Nothing opens this modal yet");
    doc.pages[0]!.canvas!.shapes[0]!.items[1] = buttonItem("order", {
      type: "modal",
      modalId: "alone",
    });
    expect(openedBy(doc, "alone")).toBe("Opened by “Pre-order Mote”");
  });
});

describe("resizing", () => {
  it("keeps shapes where they are, and says how many are now drafts", () => {
    const doc = site();
    // The modal is 480 by 336 and its form shape starts at 24: a smaller modal still touches it.
    expect(resizeFrame(doc, "preorder", { w: 384, h: 240 })).toBe(0);
    // A shape that starts to the right of the new width is off the modal.
    doc.modals[0]!.frame.shapes[0]!.x = 300;
    expect(resizeFrame(doc, "preorder", { w: 288, h: 192 })).toBe(1);
    expect(doc.modals[0]!.frame.shapes[0]!.x).toBe(300);
  });
});
