import { FONT_NAMES, type Item } from "@site-builder/schema";
import { Button } from "@site-builder/ui/components/button";
import { cn } from "@site-builder/ui/lib/utils";
import { AlignCenter, AlignLeft, AlignRight, Minus, Plus, WrapText } from "lucide-react";
import { useState } from "react";

type Text = Extract<Item, { type: "text" }>;
const ALIGNS = [
  { value: "left", label: "Align left", Icon: AlignLeft },
  { value: "center", label: "Align centre", Icon: AlignCenter },
  { value: "right", label: "Align right", Icon: AlignRight },
] as const;
const MIN_SIZE = 8;
const MAX_SIZE = 200;
const clamp = (size: number) => Math.min(MAX_SIZE, Math.max(MIN_SIZE, Math.round(size)));

/** The size in px: a number that is applied when it is left or Enter is pressed, so typing "16" does not pass through 1. */
function SizeField({ size, onSize }: { size: number; onSize: (size: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const apply = () => {
    const typed = Number(draft);
    setDraft(null);
    if (draft !== null && Number.isFinite(typed) && draft.trim() !== "") onSize(clamp(typed));
  };
  return (
    <div
      role="group"
      aria-label="Font size"
      className="flex items-center rounded-lg border bg-muted/40"
    >
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Smaller"
        disabled={size <= MIN_SIZE}
        onClick={() => onSize(clamp(size - 1))}
        className="h-8 w-7"
      >
        <Minus />
      </Button>
      <input
        type="number"
        min={MIN_SIZE}
        max={MAX_SIZE}
        aria-label="Font size in pixels"
        value={draft ?? size}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={apply}
        onKeyDown={(event) => {
          if (event.key === "Enter") apply();
        }}
        className="h-8 w-10 [appearance:textfield] bg-transparent text-center text-sm outline-none focus-visible:ring-2 focus-visible:ring-(--cv-sig) [&::-webkit-inner-spin-button]:appearance-none"
      />
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Larger"
        disabled={size >= MAX_SIZE}
        onClick={() => onSize(clamp(size + 1))}
        className="h-8 w-7"
      >
        <Plus />
      </Button>
    </div>
  );
}

/**
 * What the bar over a text offers: its font, size, colour, alignment and whether it wraps to the
 * box. Each change is one edit; the keystrokes and steps of one field share an undo step.
 */
export function TextControls({
  item,
  colour,
  onChange,
}: {
  item: Text;
  /** The colour the text is drawn in now (its own, or the one it takes from what is behind it). */
  colour: string;
  onChange: (item: Text, group?: string) => void;
}) {
  const group = `item:${item.id}`;
  return (
    <>
      <select
        aria-label="Font"
        value={item.font ?? ""}
        onChange={(event) =>
          onChange({ ...item, font: (event.target.value || null) as Text["font"] })
        }
        className="h-8 w-[124px] rounded-lg border bg-transparent px-1.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-(--cv-sig)"
      >
        <option value="">Site font</option>
        {FONT_NAMES.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </select>
      <SizeField size={item.size} onSize={(size) => onChange({ ...item, size }, `${group}:size`)} />
      <input
        type="color"
        aria-label="Font colour"
        title="Font colour"
        value={colour}
        onChange={(event) =>
          onChange({ ...item, color: event.target.value.toLowerCase() }, `${group}:colour`)
        }
        className="size-8 shrink-0 cursor-pointer rounded-lg border bg-transparent p-1"
      />
      <div role="group" aria-label="Alignment" className="flex">
        {ALIGNS.map(({ value, label, Icon }) => (
          <Button
            key={value}
            variant="ghost"
            size="icon-sm"
            aria-pressed={item.align === value}
            aria-label={label}
            title={label}
            onClick={() => onChange({ ...item, align: value })}
            className={cn(item.align === value && "text-(--cv-sig)")}
          >
            <Icon />
          </Button>
        ))}
      </div>
      <Button
        variant="ghost"
        size="sm"
        aria-pressed={item.wrap}
        title={
          item.wrap
            ? "Wrapping: long lines break to fit the box. Press to keep lines exactly as typed."
            : "Not wrapping: lines break only where you press Enter. Press to wrap to the box."
        }
        onClick={() => onChange({ ...item, wrap: !item.wrap })}
        className={cn("w-[92px] font-normal", item.wrap && "text-(--cv-sig)")}
      >
        <WrapText />
        {item.wrap ? "Wrap on" : "Wrap off"}
      </Button>
    </>
  );
}
