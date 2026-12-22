import type { SizeTemplate } from "@site-builder/canvas";
import { outlineScale, SizeChip } from "./size-chips";

/**
 * "Size (optional)", over the tools while Rectangle or Sphere is on: pick a size and the shape
 * follows the pointer as an outline, to be placed with a click.
 */
export function SizeStrip({
  list,
  active,
  onPick,
}: {
  list: readonly SizeTemplate[];
  /** The name of the template that is on, or null for "Any size". */
  active: string | null;
  /** `keyboard`: the chip was pressed with Enter or Space, which places the shape for you. */
  onPick: (size: SizeTemplate | null, keyboard: boolean) => void;
}) {
  const k = outlineScale(list, 26, 16);
  return (
    <div
      role="group"
      aria-label="Size template, optional"
      className="absolute bottom-24 left-1/2 z-10 flex max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-2.5 rounded-xl border bg-card py-[5px] pr-[5px] pl-3.5 text-card-foreground"
    >
      <span className="whitespace-nowrap">
        Size <span className="text-muted-foreground">(optional)</span>
      </span>
      <div className="flex min-w-0 gap-0.5 overflow-x-auto p-px">
        <SizeChip
          flat
          dashed
          name="Any size"
          dims="Draw it as big as you like"
          box={{ w: 20, h: 14 }}
          on={active === null}
          onClick={(keyboard) => onPick(null, keyboard)}
        />
        {list.map((q) => (
          <SizeChip
            flat
            key={q.name}
            name={q.name}
            dims={`${q.w} by ${q.h}`}
            box={{ w: q.w * k, h: q.h * k }}
            on={q.name === active}
            onClick={(keyboard) => onPick(q, keyboard)}
          />
        ))}
      </div>
    </div>
  );
}
