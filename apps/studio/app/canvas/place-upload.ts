import type { Asset, Item, Shape, SiteDocument } from "@site-builder/schema";
import { addAsset, newAssetId } from "../lib/assets";
import { addItem, itemAt, looseShape, newItem, pageBox, putItem, SLOT_KINDS } from "./items";
import type { ItemKind } from "./items";
import { shapeAt, type Point } from "./shapes";
import { frameOf } from "./frames";

type FileItem = Extract<Item, { assetId: string | null }>;

type Upload = Pick<Asset, "kind" | "url" | "bytes" | "originalBytes">;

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

/**
 * Edit: records an uploaded file and puts it where it was dropped, as one step. On an empty slot
 * of the right kind (a picture slot takes a picture) it fills the slot; on a shape it becomes a new
 * item there; on bare page it becomes a `loose` shape. Returns where it went, or null when the
 * file is not one that an item can show.
 */
export function placeUpload(
  doc: SiteDocument,
  pageId: string,
  upload: Upload,
  at: Point,
  snapOn: boolean,
  /** The still picture of a model, taken before it is placed, so both are one step. */
  still?: Upload,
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
  let posterId: string | null = null;
  if (still && type === "object") {
    posterId = newAssetId();
    addAsset(doc, posterId, {
      kind: still.kind,
      url: still.url,
      bytes: still.bytes,
      originalBytes: still.originalBytes,
    });
  }
  const file = posterId ? { assetId, posterId } : { assetId };
  const target = shapeAt(frame, at);
  const slot = target ? itemAt(target, at) : null;
  if (target && slot && "assetId" in slot && SLOT_KINDS[slot.type]?.includes(upload.kind)) {
    // The picture of the model that was there before does not stay.
    const emptied = slot.type === "object" ? { ...slot, posterId: null } : slot;
    putItem(doc, pageId, target.id, { ...emptied, ...file });
    return { shapeId: target.id, itemId: slot.id };
  }
  if (target) {
    const item = { ...newItem(type, target, at, snapOn), ...file } as FileItem;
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
  const item = { ...newItem(type, area, at, snapOn), ...file } as FileItem;
  const loose = looseShape(frame, item, pageBox(area, item));
  frame.shapes.push(loose);
  return { shapeId: loose.id, itemId: item.id };
}
