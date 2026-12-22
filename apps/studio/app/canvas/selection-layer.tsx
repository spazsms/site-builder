import type { Frame, Shape } from "@site-builder/schema";
import { memo } from "react";
import type { Box } from "./shapes";
import type { View } from "./view";

export type Corner = "nw" | "ne" | "sw" | "se";
const CORNERS: Corner[] = ["nw", "ne", "sw", "se"];
const CURSOR: Record<Corner, string> = {
  nw: "nwse-resize",
  se: "nwse-resize",
  ne: "nesw-resize",
  sw: "nesw-resize",
};
const CORNER_NAME: Record<Corner, string> = {
  nw: "top left",
  ne: "top right",
  sw: "bottom left",
  se: "bottom right",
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
  draft,
  onResizeStart,
}: {
  frame: Frame;
  view: View;
  /** The selected shape, as it is while it is being moved. */
  selected: Shape | null;
  draft: Draft | null;
  onResizeStart: (corner: Corner, event: React.PointerEvent) => void;
}) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      <Outlines frame={frame} view={view} skip={selected?.id ?? null} />
      {selected && (
        <>
          <Outline shape={selected} view={view} color={SELECTION} width={1.5} dashed={false} />
          {CORNERS.map((corner) => {
            const box = onScreen(view, selected);
            const x = corner.endsWith("w") ? box.left : box.left + box.width;
            const y = corner.startsWith("n") ? box.top : box.top + box.height;
            return (
              <div
                key={corner}
                data-handle={corner}
                title={`Resize from ${CORNER_NAME[corner]}`}
                onPointerDown={(event) => onResizeStart(corner, event)}
                className="pointer-events-auto absolute size-3 touch-none rounded-full border-[1.5px] bg-white"
                style={{
                  left: x - 6,
                  top: y - 6,
                  borderColor: SELECTION,
                  cursor: CURSOR[corner],
                }}
              />
            );
          })}
        </>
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
