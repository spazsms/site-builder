import type { ResizeHandle } from "@site-builder/canvas";
import type { Frame, Item, Shape } from "@site-builder/schema";
import { X } from "lucide-react";
import { memo, useLayoutEffect, useState } from "react";
import { itemLabel, pageBox } from "./items";
import { itemAnchor } from "@site-builder/canvas";
import type { Box } from "./shapes";
import type { View } from "./view";

export type Corner = ResizeHandle;
const HANDLES: Corner[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
const CURSOR: Record<Corner, string> = {
  nw: "nwse-resize",
  se: "nwse-resize",
  ne: "nesw-resize",
  sw: "nesw-resize",
  n: "ns-resize",
  s: "ns-resize",
  e: "ew-resize",
  w: "ew-resize",
};
const CORNER_NAME: Record<Corner, string> = {
  nw: "top left",
  ne: "top right",
  sw: "bottom left",
  se: "bottom right",
  n: "top",
  e: "right",
  s: "bottom",
  w: "left",
};
/** The selection outline stays this blue in both studio themes, as the design has it. */
const SELECTION = "#2a3cff";

/** A shape's box on the screen: the page's px scaled by the zoom and moved by the view. */
export const onScreen = (view: View, box: Box) => ({
  left: view.x + box.x * view.z,
  top: view.y + box.y * view.z,
  width: box.w * view.z,
  height: box.h * view.z,
});

const polygon = (shape: Pick<Shape, "points">) =>
  shape.points.map(([x, y]) => `${x * 100},${y * 100}`).join(" ");
const hasOutline = (shape: Pick<Shape, "type" | "points">) =>
  (shape.type === "free" || shape.type === "sketch") && shape.points.length >= 3;

/** The outline of one shape: a box, an ellipse, or the free form's own line. */
function Outline({
  shape,
  view,
  color,
  width,
  dashed,
}: {
  shape: Box & Pick<Shape, "type" | "points">;
  view: View;
  color: string;
  width: number;
  dashed: boolean;
}) {
  const style = onScreen(view, shape);
  if (hasOutline(shape)) {
    return (
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute overflow-visible"
        style={style}
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
      >
        <polygon
          points={polygon(shape)}
          fill="none"
          stroke={color}
          strokeWidth={width}
          strokeDasharray={dashed ? "5 4" : undefined}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    );
  }
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute box-border"
      style={{
        ...style,
        border: `${width}px ${dashed ? "dashed" : "solid"} ${color}`,
        borderRadius: shape.type === "sphere" ? "50%" : shape.type === "rect" ? 8 * view.z : 0,
      }}
    />
  );
}

/** One faint outline. Memoised, so selecting a shape redraws two of a hundred, not all of them. */
const FaintOutline = memo(function FaintOutline({
  shape,
  view,
  hidden,
}: {
  shape: Shape;
  view: View;
  hidden: boolean;
}) {
  if (hidden) return null;
  return <Outline shape={shape} view={view} color="rgba(42, 60, 255, 0.4)" width={1} dashed />;
});

/** Every shape's faint outline, so an empty one can be seen. */
function Outlines({ frame, view, skip }: { frame: Frame; view: View; skip: string | null }) {
  return (
    <>
      {frame.shapes.map((shape) => (
        <FaintOutline key={shape.id} shape={shape} view={view} hidden={shape.id === skip} />
      ))}
    </>
  );
}

type Sizes = Record<string, { w: number; h: number }>;

/**
 * A text is as big as its words: the box saved for it only bounds them. Its outline takes the size
 * it is drawn at, read from the page after each change.
 */
function useTextSizes(items: readonly Item[]) {
  const [sizes, setSizes] = useState<Sizes>({});
  // Every render: a text added, removed or newly selected is watched from then on.
  useLayoutEffect(() => {
    const texts = items.filter((item) => item.type === "text");
    const observer = new ResizeObserver(() => {
      const next: Sizes = {};
      for (const item of texts) {
        const el = document.getElementById(itemAnchor(item.id));
        if (el?.offsetWidth) next[item.id] = { w: el.offsetWidth, h: el.offsetHeight };
      }
      setSizes((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next));
    });
    for (const item of texts) {
      const el = document.getElementById(itemAnchor(item.id));
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  });
  return sizes;
}

/** A text is as tall as its words: only its width can be set, and only when it wraps. */
const handlesFor = (item: Item): Corner[] =>
  item.type !== "text" ? HANDLES : item.wrap ? ["e", "w"] : [];

/** The round handles on a box that is selected: its corners and the middles of its sides. */
function Handles({
  box,
  what,
  onStart,
  handles = HANDLES,
}: {
  handles?: Corner[];
  box: ReturnType<typeof onScreen>;
  what: "shape" | "item";
  onStart: (corner: Corner, event: React.PointerEvent) => void;
}) {
  return handles.map((corner) => {
    const x = box.left + box.width * (corner.includes("w") ? 0 : corner.includes("e") ? 1 : 0.5);
    const y = box.top + box.height * (corner.includes("n") ? 0 : corner.includes("s") ? 1 : 0.5);
    return (
      <div
        key={corner}
        data-handle={what === "shape" ? corner : undefined}
        data-item-handle={what === "item" ? corner : undefined}
        title={`Resize from ${CORNER_NAME[corner]}`}
        onPointerDown={(event) => onStart(corner, event)}
        className="pointer-events-auto absolute size-3 touch-none rounded-full border-[1.5px] bg-white"
        style={{ left: x - 6, top: y - 6, borderColor: SELECTION, cursor: CURSOR[corner] }}
      />
    );
  });
}

/** What the editor shows while an item is dragged: where it would be, and where it would land. */
export interface ItemDrag {
  /** The item's box on the page. */
  box: Box;
  /** The shape that would take it; null for the page, or for its own shape. */
  into: Shape | null;
  /** True when it would go to the page as a loose shape. */
  toPage: boolean;
}

export interface Draft {
  type: "rect" | "sphere" | "free";
  box: Box;
  points: [number, number][];
}

/**
 * What the editor draws over the page, in screen px: the outline of every shape, the selected one
 * with its handles, and the shape being drawn. The page under it is inert; this layer is what the
 * pointer meets (handles) or passes through (`pointer-events: none`) to the workspace.
 */
export function SelectionLayer({
  frame,
  view,
  selected,
  selectedItem,
  draft,
  drag,
  canEdit,
  onResizeStart,
  onItemResizeStart,
  onItemDelete,
}: {
  frame: Frame;
  view: View;
  /** The selected shape, as it is while it is being moved. */
  selected: Shape | null;
  /** The selected item of that shape, as it is while it is being resized. */
  selectedItem: Item | null;
  draft: Draft | null;
  drag: ItemDrag | null;
  canEdit: boolean;
  onResizeStart: (corner: Corner, event: React.PointerEvent) => void;
  onItemResizeStart: (corner: Corner, event: React.PointerEvent) => void;
  onItemDelete: (itemId: string) => void;
}) {
  const items = selected?.items.map((item) => (item.id === selectedItem?.id ? selectedItem : item));
  const sizes = useTextSizes(items ?? []);
  /** Where an item of the selected shape is drawn, on the screen. */
  const drawn = (shape: Shape, item: Item) =>
    onScreen(view, { ...pageBox(shape, item), ...sizes[item.id] });
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      <Outlines frame={frame} view={view} skip={selected?.id ?? null} />
      {selected && (
        <>
          <Outline shape={selected} view={view} color={SELECTION} width={1.5} dashed={false} />
          {!selectedItem && (
            <Handles box={onScreen(view, selected)} what="shape" onStart={onResizeStart} />
          )}
          {items!.map((item) => {
            const chosen = item.id === selectedItem?.id;
            // Carried off its shape, the dashed box is its outline.
            if (chosen && drag) return null;
            const box = drawn(selected, item);
            return (
              <div key={item.id} data-item-outline={item.id}>
                <div
                  className="pointer-events-none absolute box-border"
                  style={{
                    ...box,
                    border: `${chosen ? 1.5 : 1}px ${chosen ? "solid" : "dashed"} ${SELECTION}`,
                  }}
                >
                  {/* An empty slot draws nothing on the page, so it says what it is waiting for. */}
                  {"assetId" in item && item.assetId === null && (
                    <span className="flex size-full items-center justify-center p-1 text-center text-xs leading-tight text-[#2a3cff]">
                      Drop a file here
                    </span>
                  )}
                </div>
                {canEdit && !drag && !chosen && (
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-label={`Delete ${itemLabel(item)}`}
                    title={`Delete ${itemLabel(item)}`}
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={() => onItemDelete(item.id)}
                    className="pointer-events-auto absolute flex size-[18px] items-center justify-center rounded-full bg-primary text-primary-foreground"
                    style={{ left: box.left + box.width - 9, top: box.top - 9 }}
                  >
                    <X className="size-3" strokeWidth={2.4} />
                  </button>
                )}
              </div>
            );
          })}
          {selectedItem && canEdit && !drag && (
            <Handles
              box={drawn(selected, selectedItem)}
              what="item"
              handles={handlesFor(selectedItem)}
              onStart={onItemResizeStart}
            />
          )}
        </>
      )}
      {drag?.into && (
        <>
          <Outline shape={drag.into} view={view} color={SELECTION} width={2} dashed={false} />
          <p
            className="pointer-events-none absolute rounded-[0.35em] bg-[#2a3cff] px-2 py-0.5 text-xs leading-snug font-medium whitespace-nowrap text-white"
            style={{
              left: onScreen(view, drag.into).left,
              top: onScreen(view, drag.into).top - 24,
            }}
          >
            Drop in {drag.into.name || drag.into.type}
          </p>
        </>
      )}
      {drag && (
        <div
          className="pointer-events-none absolute box-border"
          style={{
            ...onScreen(view, drag.box),
            border: `1.5px dashed ${SELECTION}`,
            background: "rgba(42, 60, 255, 0.08)",
          }}
        >
          {drag.toPage && (
            <p className="absolute bottom-full left-0 mb-1 rounded-[0.35em] bg-[#2a3cff] px-2 py-0.5 text-xs leading-snug font-medium whitespace-nowrap text-white">
              Drop on the page
            </p>
          )}
        </div>
      )}
      {draft && (
        <Outline
          shape={{ ...draft.box, type: draft.type, points: draft.points }}
          view={view}
          color={SELECTION}
          width={1.5}
          dashed
        />
      )}
    </div>
  );
}
