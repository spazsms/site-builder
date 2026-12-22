import { Button } from "@site-builder/ui/components/button";
import { cn } from "@site-builder/ui/lib/utils";
import { Magnet, Pin, PinOff, Trash2 } from "lucide-react";
import type { ComponentProps } from "react";

function BarButton({ on, className, ...props }: { on?: boolean } & ComponentProps<typeof Button>) {
  return (
    <Button
      variant="ghost"
      aria-pressed={on}
      className={cn(
        "h-[50px] min-w-[54px] flex-col gap-[3px] rounded-lg px-2 text-xs font-normal",
        on && "text-(--cv-sig)",
        className,
      )}
      {...props}
    />
  );
}

/**
 * The toolbar over the selected shape: snap to the grid, pin to the page or float over it, delete.
 * The tools that put things in the shape come in step 10.
 */
export function ShapeBar({
  name,
  pinned,
  snapOn,
  onSnap,
  onPin,
  onDelete,
  style,
}: {
  name: string;
  pinned: boolean;
  snapOn: boolean;
  onSnap: () => void;
  onPin: () => void;
  onDelete: () => void;
  style: React.CSSProperties;
}) {
  return (
    <div
      role="toolbar"
      aria-label={`${name}, shape tools`}
      className="absolute z-10 flex items-center gap-0.5 rounded-xl border bg-card p-1 text-card-foreground"
      style={style}
    >
      <BarButton
        on={snapOn}
        onClick={onSnap}
        title={
          snapOn ? "Snap is on: shapes sit on a 24 px grid" : "Snap is off: shapes move by 1 px"
        }
      >
        <Magnet className="size-[18px]" />
        Snap
      </BarButton>
      <BarButton
        on={pinned}
        onClick={onPin}
        title={
          pinned
            ? "Pinned: it scrolls with the page. Make it float."
            : "Floating: it stays on the screen. Pin it."
        }
      >
        {pinned ? <Pin className="size-[18px]" /> : <PinOff className="size-[18px]" />}
        {pinned ? "Pinned" : "Floating"}
      </BarButton>
      <BarButton onClick={onDelete} title="Delete this shape">
        <Trash2 className="size-[18px]" />
        Delete
      </BarButton>
    </div>
  );
}
