import type { SizeTemplate } from "@site-builder/canvas";
import { cn } from "@site-builder/ui/lib/utils";
import { useId } from "react";

/** One size template: an outline of it, its name and "w by h". `dashed` is "No template". */
export function SizeChip({
  name,
  dims,
  box,
  on,
  dashed,
  flat,
  onClick,
}: {
  name: string;
  dims: string;
  /** The outline, in px. */
  box: { w: number; h: number };
  on: boolean;
  dashed?: boolean;
  /** One line (outline, name, size) for the strip along the bottom, instead of a stack. */
  flat?: boolean;
  /** `keyboard`: pressed with Enter or Space, not a pointer. */
  onClick: (keyboard: boolean) => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      title={dims}
      onClick={(event) => onClick(event.detail === 0)}
      className={cn(
        "flex min-w-0 items-center rounded-lg border-2 border-transparent text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-(--cv-sig)",
        flat ? "h-9 flex-none gap-1.5 px-2 whitespace-nowrap" : "flex-col gap-0.5 px-1 py-2",
        on && "border-(--cv-sig) bg-accent",
      )}
    >
      <span aria-hidden="true" className="flex h-7 items-center">
        <b
          className={cn("block border border-foreground/70", dashed && "border-dashed")}
          style={{ width: Math.max(5, box.w), height: Math.max(4, box.h) }}
        />
      </span>
      <span className="font-medium">{name}</span>
      <small className={cn("text-xs text-muted-foreground", flat && "sr-only")}>{dims}</small>
    </button>
  );
}

/** The outlines of a list of templates, scaled to fit one box, so they are drawn to scale. */
export const outlineScale = (list: readonly SizeTemplate[], w = 40, h = 26) =>
  Math.min(w / Math.max(...list.map((q) => q.w), 1), h / Math.max(...list.map((q) => q.h), 1));

/**
 * The row of size templates in the new-page and settings dialogs. The first chip, `none`, is "No
 * template" and is drawn dashed.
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
  const k = outlineScale(list);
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
        <SizeChip
          name="No template"
          dims={none.dims}
          box={{ w: 34, h: 24 }}
          on={active === null}
          dashed
          onClick={() => onPick(null)}
        />
        {list.map((q) => (
          <SizeChip
            key={q.name}
            name={q.name}
            dims={`${q.w} by ${q.h}`}
            box={{ w: q.w * k, h: q.h * k }}
            on={q.name === active}
            onClick={() => onPick(q)}
          />
        ))}
      </div>
    </div>
  );
}
