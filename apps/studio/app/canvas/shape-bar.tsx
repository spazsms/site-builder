import type { Shape, SiteDocument } from "@site-builder/schema";
import { Magnet, Pin, PinOff, Trash2 } from "lucide-react";
import { BarButton, Divider, ITEM_ICON } from "./bar-button";
import { FillPopover } from "./fill-popover";
import { ITEM_KINDS, type ItemKind } from "./items";

/**
 * The toolbar over the selected shape: put something in it (text, a button, a picture or a file),
 * snap to the grid, pin to the page or float over it, delete.
 */
export function ShapeBar({
  name,
  pinned,
  fill,
  theme,
  onFill,
  snapOn,
  onSnap,
  onPin,
  onDelete,
  onAdd,
  style,
}: {
  name: string;
  pinned: boolean;
  fill: Shape["fill"];
  theme: SiteDocument["theme"];
  onFill: (fill: string | null, group?: string) => void;
  snapOn: boolean;
  onSnap: () => void;
  onPin: () => void;
  onDelete: () => void;
  onAdd: (kind: ItemKind) => void;
  style: React.CSSProperties;
}) {
  return (
    <div
      role="toolbar"
      aria-label={`${name}, shape tools`}
      className="absolute z-10 flex items-center gap-0.5 rounded-xl border bg-card p-1 text-card-foreground"
      style={style}
    >
      {ITEM_KINDS.map(({ type, label }) => {
        const Icon = ITEM_ICON[type];
        return (
          <BarButton key={type} onClick={() => onAdd(type)} title={`Add ${label} to this shape`}>
            <Icon className="size-[18px]" />
            {label}
          </BarButton>
        );
      })}
      <FillPopover fill={fill} theme={theme} onFill={onFill} />
      <Divider />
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
