import { useEffect } from "react";
import { useEditor } from "./editor-store";

/** Ctrl or Cmd+Z undoes; Shift+Ctrl or Cmd+Z and Ctrl or Cmd+Y redo. Text fields keep their own undo. */
export function useEditorShortcuts() {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
      const target = event.target;
      if (
        target instanceof Element &&
        target.closest("input, textarea, select, [contenteditable]")
      ) {
        return;
      }
      const key = event.key.toLowerCase();
      const { undo, redo } = useEditor.getState();
      if (key === "z") (event.shiftKey ? redo : undo)();
      else if (key === "y") redo();
      else return;
      event.preventDefault();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);
}
