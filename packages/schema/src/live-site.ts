import type { Frame, Item, Shape } from "./canvas";
import type { SiteDocument } from "./site-document";

/**
 * The document a visitor may get: without the drafts that the studio keeps in it. It drops shapes
 * that are fully off their frame, media items without a file, shapes with nothing in them, and every
 * asset that nothing live uses: the studio keeps the record of a file after its last use is deleted.
 */
export function liveSite(doc: SiteDocument): SiteDocument {
  const liveShapes = (frame: Frame, grows: boolean): Frame => ({
    ...frame,
    shapes: frame.shapes.flatMap((shape) => {
      const items = shape.items.filter((item) => !isEmptyMedia(item, doc));
      return isOnFrame(shape, frame, grows) && items.length > 0 ? [{ ...shape, items }] : [];
    }),
  });
  const pages = doc.pages.map((page) =>
    page.canvas ? { ...page, canvas: liveShapes(page.canvas, true) } : page,
  );
  const modals = doc.modals.map((modal) => ({ ...modal, frame: liveShapes(modal.frame, false) }));

  // By value, not by key, so an asset that a block names in any prop counts as used.
  const used = textsIn([pages, modals]);
  const assets = Object.fromEntries(Object.entries(doc.assets).filter(([id]) => used.has(id)));
  return { ...doc, pages, modals, assets };
}

/**
 * Whether any of a shape is on its frame. A page grows down with its shapes (`grows`), so only a
 * modal has a bottom edge to be off. The renderer and the editor use this rule too, so what the
 * studio calls a draft is what the site leaves out.
 */
export const isOnFrame = (shape: Shape, frame: Frame, grows = false) =>
  shape.x < frame.w &&
  shape.x + shape.w > 0 &&
  shape.y + shape.h > 0 &&
  (grows || shape.y < frame.h);

/** Whether a media item has no file, or one that is no longer in the document: the site leaves it out. */
export const isEmptyMedia = (item: Item, doc: SiteDocument) =>
  "assetId" in item && (item.assetId === null || !Object.hasOwn(doc.assets, item.assetId));

function textsIn(value: unknown, found = new Set<string>()): Set<string> {
  if (typeof value === "string") found.add(value);
  else if (value && typeof value === "object") {
    for (const child of Object.values(value)) textsIn(child, found);
  }
  return found;
}
