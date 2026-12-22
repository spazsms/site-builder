import type { Item, Shape } from "@site-builder/schema";
import { useEffect } from "react";
import { nudgeItem } from "./items";
import { isArrow, nudge } from "./shapes";

/** Keys that are for the control that has focus, not for the page behind it. */
const OWN_KEYS =
  "input, textarea, select, [data-prompt], [contenteditable='true'], [role='dialog'], [role='radio'], [role='slider'], [role='tab'], [role='menuitem']";

/**
 * The page's keyboard: the arrow keys move the selected shape, or its selected item (24 px, or 1 px
 * with snap off), with Shift they resize it, Delete removes it and Escape lets go of it. Only while focus is not in a
 * field, a dialog or a control that uses the same keys. Everything a mouse can do to a shape, these
 * keys can do.
 */
export function useCanvasKeys({
  shape,
  item,
  snapOn,
  enabled,
  onChange,
  onItemChange,
  onDelete,
  onItemDelete,
  onEdit,
  onClear,
}: {
  shape: Shape | null;
  /** The selected item of that shape: the keys then act on it, not on the shape. */
  item: Item | null;
  snapOn: boolean;
  enabled: boolean;
  /** `group` joins the presses of one burst into one undo step. */
  onChange: (shape: Shape, group: string) => void;
  onItemChange: (shape: Shape, item: Item, group: string) => void;
  onDelete: (shape: Shape) => void;
  onItemDelete: (shape: Shape, item: Item) => void;
  /** Enter on a selected text: edit its words where they stand. */
  onEdit: (shape: Shape, item: Item) => void;
  /** Escape: lets go of the item, then of the shape. */
  onClear: () => void;
}) {
  useEffect(() => {
    if (!shape) return;
    const key = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.target instanceof Element && event.target.closest(OWN_KEYS)) return;
      if (event.key === "Escape") {
        onClear();
      } else if (!enabled) {
        return;
      } else if (
        event.key === "Enter" &&
        item?.type === "text" &&
        // Enter on a button or a link presses it; it is not for the text.
        !(event.target instanceof Element && event.target.closest("button, a, summary"))
      ) {
        event.preventDefault();
        onEdit(shape, item);
      } else if (isArrow(event.key) && item) {
        event.preventDefault();
        const next = nudgeItem(shape, item, event.key, event.shiftKey, snapOn);
        if (next !== item)
          onItemChange(shape, next, `item:${item.id}:${event.shiftKey ? "size" : "place"}`);
      } else if (item && (event.key === "Delete" || event.key === "Backspace")) {
        event.preventDefault();
        onItemDelete(shape, item);
      } else if (isArrow(event.key)) {
        event.preventDefault();
        const next = nudge(shape, event.key, event.shiftKey, snapOn);
        if (next !== shape)
          onChange(next, `shape:${shape.id}:${event.shiftKey ? "size" : "place"}`);
      } else if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        onDelete(shape);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [
    shape,
    item,
    snapOn,
    enabled,
    onChange,
    onItemChange,
    onDelete,
    onItemDelete,
    onEdit,
    onClear,
  ]);
}
