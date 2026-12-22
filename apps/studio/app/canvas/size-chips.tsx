import type { SizeTemplate } from "@site-builder/canvas";
import { cn } from "@site-builder/ui/lib/utils";
import { useId } from "react";

/**
 * The row of size templates in the new-page and settings dialogs: an outline of each, its name and
 * "w by h". The first chip, `none`, is "No template" and is drawn dashed.
 */
export function SizeChips({
  label,
  list,
  none,
  active,
  onPick,
}: {
  label: string;
  list: readonly SizeTemplate[];
  /** The chip that clears the choice, with the size it stands for ("480 by 360", "960 wide"). */
  none: { dims: string };
  /** The name of the chosen template, or null for none. */
  active: string | null;
  onPick: (size: SizeTemplate | null) => void;
}) {
  const id = useId();
  const widest = Math.max(...list.map((q) => q.w), 1);
  const tallest = Math.max(...list.map((q) => q.h), 1);
  const k = Math.min(40 / widest, 26 / tallest);
  const chip = (
    name: string,
    dims: string,
    size: SizeTemplate | null,
    box: { w: number; h: number },
  ) => {
    const on = (size?.name ?? null) === active;
    return (
      <button
        key={name}
        type="button"
        aria-pressed={on}
        onClick={() => onPick(size)}
        className={cn(
          "flex min-w-0 flex-col items-center gap-0.5 rounded-lg border-2 border-transparent px-1 py-2 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-(--cv-sig)",
          on && "border-(--cv-sig) bg-accent",
        )}
      >
        <span aria-hidden="true" className="flex h-7 items-center">
          <b
            className={cn("block border border-foreground/70", !size && "border-dashed")}
            style={{ width: Math.max(5, box.w), height: Math.max(4, box.h) }}
          />
        </span>
        <span className="font-medium">{name}</span>
        <small className="text-xs text-muted-foreground">{dims}</small>
      </button>
    );
  };
  return (
    <div className="grid gap-1.5">
      <div id={id}>
        {label} <span className="text-muted-foreground">(optional)</span>
      </div>
      <div
        role="group"
        aria-labelledby={id}
        className="grid grid-cols-[repeat(auto-fit,minmax(92px,1fr))] gap-1 rounded-xl border p-1"
      >
        {chip("No template", none.dims, null, { w: 34, h: 24 })}
        {list.map((q) => chip(q.name, `${q.w} by ${q.h}`, q, { w: q.w * k, h: q.h * k }))}
      </div>
    </div>
  );
}
