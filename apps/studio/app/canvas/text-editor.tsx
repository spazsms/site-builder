import { itemAnchor } from "@site-builder/canvas";
import { MAX_PROP_TEXT, type Item, type SiteDocument } from "@site-builder/schema";
import { useEffect, useRef } from "react";

type Text = Extract<Item, { type: "text" }>;

// The same look as `canvas.css` gives a text on the page, so the words do not jump when editing starts.
const LOOK = {
  title: { weight: 500, line: 1.12, spacing: "-0.025em" },
  subtitle: { weight: 500, line: 1.25, spacing: "-0.015em" },
  body: { weight: 400, line: 1.45, spacing: "normal" },
} as const;

// A font name is quoted, so a name from a document stays a name.
const fontStack = (name: string) =>
  `${JSON.stringify(name)}, ${JSON.stringify(`${name} Fallback`)}, system-ui, sans-serif`;

/**
 * Edits a text where it stands: a plain box over the text, drawn like it, while the text under it
 * is hidden. The words go to the document once, when editing ends (Escape, a click elsewhere, or
 * another item being picked), so all the typing is one undo step. A paste is plain text only.
 */
export function TextEditor({
  item,
  box,
  zoom,
  colour,
  theme,
  onCommit,
  onEnd,
}: {
  item: Text;
  /** Where the item is on the screen. */
  box: { left: number; top: number; width: number; height: number };
  zoom: number;
  colour: string;
  theme: SiteDocument["theme"];
  onCommit: (text: string) => void;
  onEnd: () => void;
}) {
  const field = useRef<HTMLTextAreaElement>(null);
  const done = useRef(false);
  // The latest of these, for the cleanup, which must not run with the ones from the first render.
  const latest = useRef({ item, onCommit });
  useEffect(() => {
    latest.current = { item, onCommit };
  });

  /**
   * Sends the words on once. `ending` is editing being over; the cleanup of the effect is not that
   * (React's strict mode runs it once on a box that is still open), so it only keeps what changed.
   */
  const save = (el = field.current, ending = true) => {
    if (done.current || !el) return;
    const changed = el.value !== latest.current.item.text;
    if (changed || ending) done.current = true;
    if (changed) latest.current.onCommit(el.value);
  };

  useEffect(() => {
    const el = field.current!;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
    const under = document.getElementById(itemAnchor(item.id));
    if (under) under.style.visibility = "hidden";
    return () => {
      if (under) under.style.visibility = "";
      // Taken away while open (another item was picked): what was typed is kept. The box is
      // already detached from its ref by now, so it is passed in.
      save(el, false);
    };
    // Once: the box lives as long as the editing does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const look = LOOK[item.role];
  const family = item.font ?? (item.role === "body" ? theme.fonts.body : theme.fonts.heading);
  return (
    <textarea
      ref={field}
      aria-label="Text"
      defaultValue={item.text}
      maxLength={MAX_PROP_TEXT}
      wrap={item.wrap ? "soft" : "off"}
      spellCheck
      onBlur={() => {
        save();
        onEnd();
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        save();
        onEnd();
      }}
      onPaste={(event) => {
        // Never the page's own markup: only the words.
        event.preventDefault();
        const el = event.currentTarget;
        const words = event.clipboardData.getData("text/plain").replace(/\r\n?/g, "\n");
        el.setRangeText(words, el.selectionStart, el.selectionEnd, "end");
        if (el.value.length > MAX_PROP_TEXT) el.value = el.value.slice(0, MAX_PROP_TEXT);
      }}
      className="absolute z-10 box-border resize-none overflow-hidden border-0 bg-transparent p-0 outline-2 outline-offset-0 outline-[#2a3cff]"
      style={{
        left: box.left,
        top: box.top,
        width: box.width,
        height: box.height,
        color: colour,
        fontFamily: fontStack(family),
        fontSize: item.size * zoom,
        fontWeight: look.weight,
        lineHeight: look.line,
        letterSpacing: look.spacing,
        textAlign: item.align,
        whiteSpace: item.wrap ? "pre-wrap" : "pre",
      }}
    />
  );
}
