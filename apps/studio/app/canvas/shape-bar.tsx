import type { Shape, SiteDocument } from "@site-builder/schema";
import type { SizeTemplate } from "@site-builder/canvas";
import { Magnet, Pin, PinOff, Trash2 } from "lucide-react";
import { BarButton, Divider, ITEM_ICON, LayerButtons } from "./bar-button";
import { FillPopover } from "./fill-popover";
import { ITEM_KINDS, type ItemKind } from "./items";
import { SizePopover } from "./size-popover";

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
  layer,
  size,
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
  /** Where the shape is in the paint order. */
  layer: { at: number; count: number; onStep: (step: 1 | -1) => void };
  /** The size templates that fit, and the size now; absent for a shape that has none (a loose one). */
  size?: {
    list: readonly SizeTemplate[];
    now: { w: number; h: number };
    onPick: (s: SizeTemplate) => void;
  };
  style: React.CSSProperties;
}) {
  return (
    <div
      role="toolbar"
      aria-label={`${name}, shape tools`}
      className="absolute z-10 flex w-max max-w-[calc(100vw-16px)] items-center gap-0.5 overflow-x-auto rounded-xl border bg-card p-1 text-card-foreground max-[900px]:right-2 max-[900px]:left-2! max-[900px]:w-auto max-[900px]:transform-none! [&>*]:shrink-0"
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
      {size && <SizePopover list={size.list} now={size.now} onPick={size.onPick} />}
      <FillPopover fill={fill} theme={theme} onFill={onFill} />
      <Divider />
      <LayerButtons {...layer} />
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
