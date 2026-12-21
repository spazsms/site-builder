import type { Frame, Item, Shape, SiteDocument } from "@site-builder/schema";
import type { CSSProperties } from "react";
import { desktopFrom, frameHeight, narrowMode, readingOrder } from "./geometry";

/** A custom property holds a number, as `--x: 24`: React leaves those without a unit. */
const vars = (properties: Record<string, string | number | undefined>) =>
  properties as CSSProperties;

const polygon = (points: Shape["points"]) =>
  `polygon(${points.map(([x, y]) => `${x * 100}% ${y * 100}%`).join(", ")})`;

/** Every item and shape sits at its own place in the frame, in px: the stylesheet scales them. */
const place = ({ x, y, w, h }: { x: number; y: number; w: number; h: number }, z: number) => ({
  "--x": x,
  "--y": y,
  "--w": w,
  "--h": h,
  "--z": z,
});

function ItemView({ item, z }: { item: Item; z: number }) {
  // shortcut: step 4 draws the text and the label only; step 5 gives each type its element.
  return (
    <div className="cv-item" data-type={item.type} style={vars(place(item, z))}>
      {item.type === "text" && (
        <p
          className="cv-text"
          data-role={item.role}
          data-align={item.align}
          data-wrap={item.wrap}
          style={vars({ "--fs": item.size, "--c": item.color ?? undefined })}
        >
          {item.text}
        </p>
      )}
      {item.type === "button" && <span className="cv-button">{item.label}</span>}
    </div>
  );
}

function ShapeView({ shape, z }: { shape: Shape; z: number }) {
  const fill = shape.fill === "match" ? "var(--cv-match)" : (shape.fill ?? undefined);
  const clip = (shape.type === "free" || shape.type === "sketch") && shape.points.length >= 3;
  return (
    <div
      className="cv-shape"
      data-type={shape.type}
      data-tablet={narrowMode(shape, 744)}
      data-phone={narrowMode(shape, 390)}
      style={vars({
        ...place(shape, z),
        "--fill": fill,
        "--clip": clip ? polygon(shape.points) : undefined,
      })}
    >
      {readingOrder(shape.items).map((item) => (
        <ItemView key={item.id} item={item} z={shape.items.indexOf(item) + 1} />
      ))}
    </div>
  );
}

/**
 * One frame (a page or a modal), drawn as the studio and the site both draw it. The frame is a CSS
 * container: `canvas.css` scales it to the width it gets, and lays the shapes out in one column
 * below `desktopFrom(frame.w)`. The DOM follows reading order; `z-index` carries the paint order,
 * which is the order of the arrays.
 */
export function FrameView({
  frame,
  grows = true,
}: {
  doc: SiteDocument;
  frame: Frame;
  /** The studio draws the editing layer over the frame (step 8). */
  editing?: boolean;
  /** A page grows down with its shapes; a modal keeps its own height. */
  grows?: boolean;
}) {
  return (
    <div className="cv-frame" style={vars({ "--from": desktopFrom(frame.w) })}>
      <div
        className="cv-stage"
        style={vars({ "--fw": frame.w, "--fh": grows ? frameHeight(frame) : frame.h })}
      >
        {readingOrder(frame.shapes).map((shape) => (
          <ShapeView key={shape.id} shape={shape} z={frame.shapes.indexOf(shape) + 1} />
        ))}
      </div>
    </div>
  );
}
