import type { Frame } from "@site-builder/schema";

const W = 84;
const H = 56;

/** A small picture of a page or modal: its shapes as boxes, scaled to fit. */
export function FrameThumb({ frame, background }: { frame: Frame; background: string }) {
  const bottom = Math.max(frame.h, ...frame.shapes.map((s) => s.y + s.h));
  const k = Math.min(W / frame.w, H / bottom);
  return (
    <span
      aria-hidden="true"
      className="relative block shrink-0 overflow-hidden rounded-md border"
      style={{ width: W, height: H, background: "var(--muted)" }}
    >
      <span
        className="absolute top-0 left-0 block overflow-hidden"
        style={{ width: frame.w * k, height: bottom * k, background }}
      >
        {frame.shapes.slice(0, 12).map((shape) => (
          <span
            key={shape.id}
            className="absolute block"
            style={{
              left: shape.x * k,
              top: shape.y * k,
              width: Math.max(2, shape.w * k),
              height: Math.max(2, shape.h * k),
              borderRadius: shape.type === "sphere" ? "50%" : 1,
              background:
                shape.fill && shape.fill !== "match" ? shape.fill : "rgba(120, 128, 150, 0.45)",
            }}
          />
        ))}
      </span>
    </span>
  );
}
