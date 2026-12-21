import { useAsset } from "@site-builder/renderer";
import type { Frame, Item, Shape, SiteDocument } from "@site-builder/schema";
import type { CSSProperties, ReactNode } from "react";
import { resolveAction, shapeAnchor, type ResolvedAction } from "./actions";
import { desktopFrom, frameHeight, inkOn, narrowMode, readingOrder } from "./geometry";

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

// A font name is quoted, so a name from a document stays a name and cannot add declarations.
const fontStack = (name: string) =>
  `${JSON.stringify(name)}, ${JSON.stringify(`${name} Fallback`)}, system-ui, sans-serif`;

/** Past this far down the page an image waits until it nears the screen. */
const EAGER_BELOW = 700;

interface Context {
  doc: SiteDocument;
  frame: Frame;
  /** The title that is this page's `h1`; every other title is an `h2`. */
  h1: string | null;
}

/** Wraps `children` in the link or button the action asks for; a plain element when it asks for none. */
function Linked({
  action,
  name,
  children,
}: {
  action: ResolvedAction;
  name?: string;
  children: ReactNode;
}) {
  if (action.kind !== "link") return children;
  return (
    <a className="cv-link" href={action.href} aria-label={name}>
      {children}
    </a>
  );
}

function TextView({
  item,
  context,
  action,
}: {
  item: Extract<Item, { type: "text" }>;
  context: Context;
  action: ResolvedAction;
}) {
  const { theme } = context.doc;
  const Tag = item.role === "title" ? (item.id === context.h1 ? "h1" : "h2") : "p";
  const font = item.font ?? (item.role === "body" ? theme.fonts.body : theme.fonts.heading);
  return (
    <Tag
      className="cv-text"
      data-role={item.role}
      data-align={item.align}
      data-wrap={item.wrap}
      style={vars({ "--fs": item.size, "--c": item.color ?? undefined, "--ff": fontStack(font) })}
    >
      <Linked action={action}>{item.text}</Linked>
    </Tag>
  );
}

function ButtonView({
  item,
  context,
  action,
}: {
  item: Extract<Item, { type: "button" }>;
  context: Context;
  action: ResolvedAction;
}) {
  const filled = item.look === "filled";
  const base = item.bg ?? context.doc.theme.colors.accent;
  const style = vars({
    // A filled button reads on its own colour; the others take their colour from the text around.
    "--bg": filled ? base : "transparent",
    "--fg": item.fg ?? (filled ? inkOn(base) : (item.bg ?? undefined)),
    "--line": item.look === "outline" ? (item.bg ?? "currentColor") : "transparent",
    "--r": item.radius,
  });
  const props = { className: "cv-button", "data-look": item.look, "data-size": item.size, style };
  if (action.kind === "link") {
    return (
      <a {...props} href={action.href}>
        {item.label}
      </a>
    );
  }
  if (action.kind === "button") {
    return (
      <button
        {...props}
        type="button"
        data-action={action.action}
        data-target={action.target ?? undefined}
      >
        {item.label}
      </button>
    );
  }
  // No action, or a target that is gone: the control is there and does nothing.
  return (
    <button {...props} type="button" disabled>
      {item.label}
    </button>
  );
}

function ImageView({
  item,
  eager,
  action,
}: {
  item: Extract<Item, { type: "image" | "gif" }>;
  eager: boolean;
  action: ResolvedAction;
}) {
  const asset = useAsset(item.assetId ?? "");
  if (!asset) return null;
  return (
    <Linked action={action} name={item.alt.trim() ? undefined : "Open link"}>
      <img
        className="cv-image"
        src={asset.url}
        alt={item.alt}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
      />
    </Linked>
  );
}

function ItemView({
  item,
  shape,
  z,
  context,
}: {
  item: Item;
  shape: Shape;
  z: number;
  context: Context;
}) {
  const action = "action" in item ? resolveAction(item.action, { ...context, shape }) : null;
  return (
    <div
      className="cv-item"
      data-type={item.type}
      data-wrap={item.type === "text" ? item.wrap : undefined}
      style={vars(place(item, z))}
    >
      {item.type === "text" && action && <TextView item={item} context={context} action={action} />}
      {item.type === "button" && action && (
        <ButtonView item={item} context={context} action={action} />
      )}
      {item.type === "image" && action && (
        <ImageView item={item} eager={shape.y + item.y < EAGER_BELOW} action={action} />
      )}
    </div>
  );
}

function ShapeView({ shape, z, context }: { shape: Shape; z: number; context: Context }) {
  const fill = shape.fill === "match" ? "var(--cv-match)" : (shape.fill ?? undefined);
  const clip = (shape.type === "free" || shape.type === "sketch") && shape.points.length >= 3;
  return (
    <div
      id={shapeAnchor(shape.id)}
      className="cv-shape"
      data-type={shape.type}
      data-tablet={narrowMode(shape, 744)}
      data-phone={narrowMode(shape, 390)}
      style={vars({
        ...place(shape, z),
        "--fill": fill,
        // Text on a dark fill is white, on a light one near-black.
        "--fg": shape.fill && shape.fill !== "match" ? inkOn(shape.fill) : undefined,
        "--clip": clip ? polygon(shape.points) : undefined,
      })}
    >
      {readingOrder(shape.items).map((item) => (
        <ItemView
          key={item.id}
          item={item}
          shape={shape}
          z={shape.items.indexOf(item) + 1}
          context={context}
        />
      ))}
    </div>
  );
}

/** The first title in reading order that has text: it is the `h1` of a page. */
export function firstTitle(frame: Frame): string | null {
  for (const shape of readingOrder(frame.shapes)) {
    const title = readingOrder(shape.items).find(
      (item) => item.type === "text" && item.role === "title" && item.text.trim() !== "",
    );
    if (title) return title.id;
  }
  return null;
}

/**
 * One frame (a page or a modal), drawn as the studio and the site both draw it. The frame is a CSS
 * container: `canvas.css` scales it to the width it gets, and lays the shapes out in one column
 * below `desktopFrom(frame.w)`. The DOM follows reading order; `z-index` carries the paint order,
 * which is the order of the arrays.
 */
export function FrameView({
  doc,
  frame,
  grows = true,
  topLevel = true,
}: {
  doc: SiteDocument;
  frame: Frame;
  /** The studio draws the editing layer over the frame (step 8). */
  editing?: boolean;
  /** A page grows down with its shapes; a modal keeps its own height. */
  grows?: boolean;
  /** False in a modal: its titles are all `h2`, since the page behind has the `h1`. */
  topLevel?: boolean;
}) {
  const context: Context = { doc, frame, h1: topLevel ? firstTitle(frame) : null };
  return (
    <div className="cv-frame" style={vars({ "--from": desktopFrom(frame.w) })}>
      <div
        className="cv-stage"
        style={vars({ "--fw": frame.w, "--fh": grows ? frameHeight(frame) : frame.h })}
      >
        {readingOrder(frame.shapes).map((shape) => (
          <ShapeView
            key={shape.id}
            shape={shape}
            z={frame.shapes.indexOf(shape) + 1}
            context={context}
          />
        ))}
      </div>
    </div>
  );
}
