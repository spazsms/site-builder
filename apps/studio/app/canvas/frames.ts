import {
  DEFAULT_MODAL_SIZE,
  DEFAULT_PAGE_SIZE,
  isOnFrame,
  type SizeTemplate,
} from "@site-builder/canvas";
import type { Action, Frame, Item, Modal, Page, SiteDocument } from "@site-builder/schema";

/**
 * The frame that an id names: a canvas page's, or a modal's. Every edit of shapes and items takes
 * this id, so a modal is edited by the same code as a page. Page ids start `page_` and modal ids
 * `m-`, so one cannot be taken for the other.
 */
export const frameOf = (doc: SiteDocument, id: string): Frame | undefined =>
  doc.pages.find((page) => page.id === id)?.canvas ?? doc.modals.find((m) => m.id === id)?.frame;

export const newModalId = () => `m-${crypto.randomUUID().slice(0, 8)}`;
export const newCanvasPageId = () => `page_${crypto.randomUUID().slice(0, 8)}`;

/** The frames of a document, with the name that tells a person which one it is. */
function* frames(doc: SiteDocument): Generator<{ frame: Frame; title: string }> {
  for (const page of doc.pages)
    if (page.canvas) yield { frame: page.canvas, title: page.seo.title };
  for (const modal of doc.modals) yield { frame: modal.frame, title: modal.name };
}

/** Every item that has an action, with the action. */
function* actionItems(doc: SiteDocument) {
  for (const { frame } of frames(doc)) {
    for (const shape of frame.shapes) {
      for (const item of shape.items) if ("action" in item) yield item;
    }
  }
}

const hits = (action: Action, target: { pageId: string } | { modalId: string }) =>
  ("pageId" in target && action.type === "page" && action.pageId === target.pageId) ||
  ("modalId" in target && action.type === "modal" && action.modalId === target.modalId);

/** The items that open a modal or page, in the order of the document. */
export const itemsOpening = (
  doc: SiteDocument,
  target: { pageId: string } | { modalId: string },
): Extract<Item, { action: Action }>[] =>
  [...actionItems(doc)].filter((item) => hits(item.action, target));

/** What an item is called in a sentence: its first line of text, its label, or its kind. */
export function itemName(item: Item): string {
  if (item.type === "text") return `“${item.text.split("\n")[0]!.trim() || "Text"}”`;
  if (item.type === "button") return `“${item.label}”`;
  return item.type === "gif" ? "GIF" : item.type[0]!.toUpperCase() + item.type.slice(1);
}

/** "Opened by “Pre-order Mote”", for the label over a modal and its settings. */
export function openedBy(doc: SiteDocument, modalId: string): string {
  const items = itemsOpening(doc, { modalId });
  if (items.length === 0) return "Nothing opens this modal yet";
  if (items.length === 1) return `Opened by ${itemName(items[0]!)}`;
  return `Opened by ${items.length} items`;
}

const slug = (name: string, fallback: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || fallback;

/** A path for a new page that no other page uses: `/pricing`, then `/pricing-2`, … */
export function freePath(doc: SiteDocument, name: string): string {
  const base = slug(name, "page");
  let path = `/${base}`;
  for (let n = 2; doc.pages.some((page) => page.path === path); n += 1) path = `/${base}-${n}`;
  return path;
}

const countOf = (list: readonly unknown[], noun: string) => `${noun} ${list.length + 1}`;
/** The name offered for a new page or modal: "Page 2", "Modal 1". */
export const defaultName = (doc: SiteDocument, kind: "page" | "modal") =>
  kind === "modal"
    ? countOf(doc.modals, "Modal")
    : countOf(
        doc.pages.filter((page) => page.canvas),
        "Page",
      );

/** Edit: adds a canvas page. The caller checked `pathError` first. */
export function addCanvasPage(
  doc: SiteDocument,
  page: { id: string; name: string; path: string; size?: SizeTemplate },
) {
  doc.pages.push({
    id: page.id,
    path: page.path,
    seo: { title: page.name, description: "" },
    sections: [],
    canvas: {
      w: page.size?.w ?? DEFAULT_PAGE_SIZE.w,
      h: page.size?.h ?? DEFAULT_PAGE_SIZE.h,
      shapes: [],
    },
  });
}

/** Edit: adds a modal, 480 by 360 unless a size template is given. */
export function addModal(
  doc: SiteDocument,
  modal: { id: string; name: string; size?: SizeTemplate },
) {
  doc.modals.push({
    id: modal.id,
    name: modal.name,
    frame: {
      w: modal.size?.w ?? DEFAULT_MODAL_SIZE.w,
      h: modal.size?.h ?? DEFAULT_MODAL_SIZE.h,
      shapes: [],
    },
  });
}

/** How many shapes stand on the frame, and so how many a resize puts off it as drafts. */
const live = (frame: Frame, page: boolean) =>
  frame.shapes.filter((shape) => isOnFrame(shape, frame, page)).length;

/**
 * Edit: gives a page or modal a new size. Shapes are not moved: those now off it stay as drafts.
 * Returns how many shapes that made drafts, for the notice.
 */
export function resizeFrame(doc: SiteDocument, id: string, size: { w: number; h: number }): number {
  const frame = frameOf(doc, id);
  if (!frame) return 0;
  const page = doc.pages.some((candidate) => candidate.id === id);
  const before = live(frame, page);
  frame.w = size.w;
  frame.h = size.h;
  return Math.max(0, before - live(frame, page));
}

/** Edit: the name a person reads for a modal. */
export function renameModal(doc: SiteDocument, modalId: string, name: string) {
  const modal = doc.modals.find((candidate) => candidate.id === modalId);
  if (modal) modal.name = name;
}

/** Edit: one of a page's name, address and search description. */
export function editPage(
  doc: SiteDocument,
  pageId: string,
  change: Partial<{ name: string; path: string; description: string }>,
) {
  const page = doc.pages.find((candidate) => candidate.id === pageId);
  if (!page) return;
  if (change.name !== undefined) page.seo.title = change.name;
  if (change.description !== undefined) page.seo.description = change.description;
  if (change.path !== undefined) page.path = change.path;
}

/** Sets every action that uses a target to `none`, so no item points at something that is gone. */
function unplug(doc: SiteDocument, target: { pageId: string } | { modalId: string }) {
  for (const item of actionItems(doc))
    if (hits(item.action, target)) item.action = { type: "none" };
}

/** A page that cannot be deleted: the home page, or the only page. */
export const isHome = (doc: SiteDocument, page: Page) => page.path === "/" || doc.pages.length < 2;

/** Edit: deletes a modal, and in the same step turns the actions that opened it into `none`. */
export function removeModal(doc: SiteDocument, modalId: string) {
  unplug(doc, { modalId });
  doc.modals = doc.modals.filter((modal) => modal.id !== modalId);
}

/** Edit: deletes a page like `removeModal` does. The home page stays. */
export function removeCanvasPage(doc: SiteDocument, pageId: string) {
  const page = doc.pages.find((candidate) => candidate.id === pageId);
  if (!page || isHome(doc, page)) return;
  unplug(doc, { pageId });
  doc.pages = doc.pages.filter((candidate) => candidate.id !== pageId);
}

export type { Modal };
