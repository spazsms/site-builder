import type { Asset, Frame, Item, Shape, SiteDocument } from "@site-builder/schema";
import { addAsset, newAssetId } from "../lib/assets";
import { addItem, itemAt, looseShape, newItem, pageBox, putItem, SLOT_KINDS } from "./items";
import type { ItemKind } from "./items";
import { shapeAt, type Point } from "./shapes";

type FileItem = Extract<Item, { assetId: string | null }>;

/** Which item shows which kind of file. */
export const ITEM_FOR_KIND: Partial<Record<Asset["kind"], ItemKind>> = {
  image: "image",
  gif: "gif",
  video: "video",
  pdf: "pdf",
  model: "object",
};

/** The room a file dropped on bare page gets: it is as big as its item's default, and no more. */
const LOOSE_AREA = { w: 336, h: 312 };

const frameOf = (doc: SiteDocument, pageId: string): Frame | undefined =>
  doc.pages.find((page) => page.id === pageId)?.canvas;

/**
 * Edit: records an uploaded file and puts it where it was dropped, as one step. On an empty slot
 * of the right kind (a picture slot takes a picture) it fills the slot; on a shape it becomes a new
 * item there; on bare page it becomes a `loose` shape. Returns where it went, or null when the
 * file is not one that an item can show.
 */
export function placeUpload(
  doc: SiteDocument,
  pageId: string,
  upload: Pick<Asset, "kind" | "url" | "bytes" | "originalBytes">,
  at: Point,
  snapOn: boolean,
): { shapeId: string; itemId: string } | null {
  const type = ITEM_FOR_KIND[upload.kind];
  const frame = frameOf(doc, pageId);
  if (!type || !frame) return null;
  const assetId = newAssetId();
  addAsset(doc, assetId, {
    kind: upload.kind,
    url: upload.url,
    bytes: upload.bytes,
    originalBytes: upload.originalBytes,
  });
  const target = shapeAt(frame, at);
  const slot = target ? itemAt(target, at) : null;
  if (target && slot && "assetId" in slot && SLOT_KINDS[slot.type]?.includes(upload.kind)) {
    putItem(doc, pageId, target.id, { ...slot, assetId });
    return { shapeId: target.id, itemId: slot.id };
  }
  if (target) {
    const item = { ...newItem(type, target, at, snapOn), assetId } as FileItem;
    addItem(doc, pageId, target.id, item);
    return { shapeId: target.id, itemId: item.id };
  }
  const area = {
    id: "",
    type: "rect",
    name: "",
    x: Math.round(at.x - LOOSE_AREA.w / 2),
    y: Math.round(at.y - LOOSE_AREA.h / 2),
    ...LOOSE_AREA,
    pinned: true,
    fill: null,
    points: [],
    items: [],
  } satisfies Shape;
  const item = { ...newItem(type, area, at, snapOn), assetId } as FileItem;
  const loose = looseShape(frame, item, pageBox(area, item));
  frame.shapes.push(loose);
  return { shapeId: loose.id, itemId: item.id };
}
