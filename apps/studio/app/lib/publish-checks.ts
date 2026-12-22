import { resolveAction } from "@site-builder/canvas";
import { isEmptyMedia, isOnFrame, type Frame, type SiteDocument } from "@site-builder/schema";

/** What the Publish panel warns about before a version goes live. None of it stops a publish. */
export interface PublishChecks {
  /** Buttons with no action, and items whose action points at something that is gone. */
  deadButtons: number;
  /** Modals that no button, image or text opens. */
  unusedModals: number;
  /** Image, video and other media items with no file: the site leaves them out. */
  emptyItems: number;
  /** Shapes beside their page or modal: the site leaves them out. */
  drafts: number;
}

/**
 * Counts what `liveSite` will leave out, and the buttons that will do nothing. A draft shape and an
 * empty item are not on the site, so they are counted once, as left out, and not as dead buttons.
 */
export function publishChecks(doc: SiteDocument): PublishChecks {
  const counts: PublishChecks = { deadButtons: 0, unusedModals: 0, emptyItems: 0, drafts: 0 };
  const opened = new Set<string>();
  const frames: { frame: Frame; grows: boolean }[] = [
    ...doc.pages.flatMap((page) => (page.canvas ? [{ frame: page.canvas, grows: true }] : [])),
    ...doc.modals.map((modal) => ({ frame: modal.frame, grows: false })),
  ];
  for (const { frame, grows } of frames) {
    for (const shape of frame.shapes) {
      if (!isOnFrame(shape, frame, grows)) {
        counts.drafts += 1;
        continue;
      }
      for (const item of shape.items) {
        if (isEmptyMedia(item, doc)) {
          counts.emptyItems += 1;
          continue;
        }
        if (!("action" in item)) continue;
        if (item.action.type === "modal") opened.add(item.action.modalId);
        const { kind } = resolveAction(item.action, { doc, frame, shape });
        if (kind === "missing" || (kind === "none" && item.type === "button")) {
          counts.deadButtons += 1;
        }
      }
    }
  }
  counts.unusedModals = doc.modals.filter((modal) => !opened.has(modal.id)).length;
  return counts;
}
