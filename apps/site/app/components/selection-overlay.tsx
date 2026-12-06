import { useEffect, useState } from "react";

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

/**
 * The studio's selection frame: an outline and a label over the section with this id. It lives in
 * the preview because the studio cannot read the DOM of an iframe from another origin. `version`
 * changes whenever the document does, so the frame follows edits.
 */
export function SelectionOverlay({
  sectionId,
  label,
  version,
}: {
  sectionId: string | null;
  label: string;
  version: unknown;
}) {
  const [box, setBox] = useState<Box | null>(null);

  useEffect(() => {
    const find = () => document.querySelector(`[data-section-id="${CSS.escape(sectionId ?? "")}"]`);
    const measure = () => {
      const rect = find()?.getBoundingClientRect();
      setBox(
        rect ? { top: rect.top, left: rect.left, width: rect.width, height: rect.height } : null,
      );
    };
    measure();
    if (!sectionId) return;
    const observer = new ResizeObserver(measure);
    const element = find();
    if (element) observer.observe(element);
    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, [sectionId, version]);

  if (!box) return null;
  return (
    <div
      aria-hidden="true"
      data-selection-overlay=""
      className="pointer-events-none fixed z-[2147483647] outline-2 -outline-offset-2 outline-[#2563eb]"
      style={box}
    >
      {/* Stays in view while a tall section scrolls past. */}
      <span
        className="absolute left-2 rounded-md bg-[#2563eb] px-2 py-1 font-sans text-xs leading-none font-semibold whitespace-nowrap text-white"
        style={{ top: Math.min(Math.max(8, 8 - box.top), Math.max(8, box.height - 28)) }}
      >
        {label}
      </span>
    </div>
  );
}
