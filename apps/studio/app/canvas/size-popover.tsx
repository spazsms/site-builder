import type { SizeTemplate } from "@site-builder/canvas";
import { Popover, PopoverContent, PopoverTrigger } from "@site-builder/ui/components/popover";
import { Maximize2 } from "lucide-react";
import { BarButton } from "./bar-button";
import { outlineScale, SizeChip } from "./size-chips";

/** The Size button of a shape's bar: the size templates that fit, and the size it has now. */
export function SizePopover({
  list,
  now,
  onPick,
}: {
  list: readonly SizeTemplate[];
  now: { w: number; h: number };
  onPick: (size: SizeTemplate) => void;
}) {
  const k = outlineScale(list);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <BarButton title="Size templates">
          <Maximize2 className="size-[18px]" />
          Size
        </BarButton>
      </PopoverTrigger>
      <PopoverContent role="group" aria-label="Size templates" className="grid w-[420px] gap-2 p-3">
        <div className="flex items-baseline justify-between px-1">
          <span className="font-medium">Size templates</span>
          <span className="text-muted-foreground">
            Now {Math.round(now.w)} by {Math.round(now.h)}
          </span>
        </div>
        {list.length === 0 ? (
          <p className="px-1 text-muted-foreground">No template fits this page.</p>
        ) : (
          <div className="grid grid-cols-4 gap-1">
            {list.map((q) => (
              <SizeChip
                key={q.name}
                name={q.name}
                dims={`${q.w} by ${q.h}`}
                box={{ w: q.w * k, h: q.h * k }}
                on={Math.round(now.w) === q.w && Math.round(now.h) === q.h}
                onClick={() => onPick(q)}
              />
            ))}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
