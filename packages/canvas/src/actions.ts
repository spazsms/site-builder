import {
  LinkUrlSchema,
  type Action,
  type Frame,
  type Shape,
  type SiteDocument,
} from "@site-builder/schema";

/**
 * What an item's action does here. A `link` is a real `<a>` that works without JavaScript; a
 * `button` needs the script (step 6 opens modals, step 14 sends forms). `none` and `missing` (the
 * action points at something that is gone, or at an address that is not safe) give no control: a
 * button shows disabled, text and images stay plain.
 */
export type ResolvedAction =
  | { kind: "link"; href: string }
  | { kind: "button"; action: "modal" | "form" | "close"; target: string | null }
  | { kind: "none" }
  | { kind: "missing" };

/** The address of a shape on its page, which a `shape` action scrolls to. */
export const shapeAnchor = (shapeId: string) => `shape-${shapeId}`;

/** The address of an item's element, which the studio moves while the item is dragged. */
export const itemAnchor = (itemId: string) => `item-${itemId}`;

export function resolveAction(
  action: Action,
  context: { doc: SiteDocument; frame: Frame; shape: Shape },
): ResolvedAction {
  const { doc, frame, shape } = context;
  switch (action.type) {
    case "none":
      return { kind: "none" };
    case "page": {
      const page = doc.pages.find((candidate) => candidate.id === action.pageId);
      return page ? { kind: "link", href: page.path } : { kind: "missing" };
    }
    case "link":
      // The schema refuses an unsafe address, but the renderer never trusts what it is handed.
      return LinkUrlSchema.safeParse(action.href).success
        ? { kind: "link", href: action.href }
        : { kind: "missing" };
    case "shape":
      return frame.shapes.some((candidate) => candidate.id === action.shapeId)
        ? { kind: "link", href: `#${shapeAnchor(action.shapeId)}` }
        : { kind: "missing" };
    case "modal":
      return doc.modals.some((modal) => modal.id === action.modalId)
        ? { kind: "button", action: "modal", target: action.modalId }
        : { kind: "missing" };
    case "form":
      return shape.items.some((item) => item.type === "field")
        ? { kind: "button", action: "form", target: shape.id }
        : { kind: "missing" };
    case "close":
      return { kind: "button", action: "close", target: null };
  }
}
