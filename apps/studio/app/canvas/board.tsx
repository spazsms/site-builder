import { CanvasProviders, FrameView } from "@site-builder/canvas";
import type { Frame, SiteDocument } from "@site-builder/schema";
import { cn } from "@site-builder/ui/lib/utils";
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { isShapeTool, type Tool } from "./tools";
import { panBy, wheelZoom, type View } from "./view";

export type Device = "desktop" | "tablet" | "phone";
/** How wide each device draws the page, in px. Desktop is the page's own width. */
export const DEVICE_WIDTHS = { tablet: 744, phone: 390 } as const;
/** The editor draws at least this much page, so there is room to draw on an empty one. */
export const MIN_PAGE_HEIGHT = 1200;
export const GRID = 24;

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || target.closest("input, textarea, select, button, a") !== null);

/**
 * The workspace: the dotted ground and the page as a board on it. Pan with the Pan tool, with the
 * space bar held, with the middle button or with the wheel; zoom with Ctrl or Cmd and the wheel.
 * The page is drawn by the same `FrameView` as the site and is inert: what is drawn is what is
 * published, and nothing on it can be followed or typed into while it is being edited.
 */
export function Board({
  doc,
  pageName,
  frame,
  view,
  ready,
  onView,
  onSize,
  tool,
  device,
  showHint,
}: {
  doc: SiteDocument;
  pageName: string;
  frame: Frame;
  view: View;
  /** False until the page has been fitted: nothing shows at the unfitted place. */
  ready: boolean;
  onView: (change: (view: View) => View) => void;
  onSize: (size: { w: number; h: number }) => void;
  tool: Tool;
  device: Device;
  /** Tell a person with an empty page how to start. */
  showHint: boolean;
}) {
  const ref = useRef<HTMLElement>(null);
  const [space, setSpace] = useState(false);
  const [grabbing, setGrabbing] = useState(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const pannable = tool === "pan" || space;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => onSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [onSize]);

  // Not a React handler: React's wheel listeners are passive, and the page must not scroll or zoom.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = el.getBoundingClientRect();
      const pointer = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      const lines = event.deltaMode === 1 ? 16 : 1;
      if (event.ctrlKey || event.metaKey)
        onView((v) => wheelZoom(v, event.deltaY * lines, pointer));
      else onView((v) => panBy(v, -event.deltaX * lines, -event.deltaY * lines));
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [onView]);

  // The space bar pans while it is held, unless it is doing something else (typing, pressing a button).
  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (event.code !== "Space" || isTyping(event.target)) return;
      event.preventDefault();
      setSpace(true);
    };
    const up = (event: KeyboardEvent) => {
      if (event.code === "Space") setSpace(false);
    };
    const blur = () => setSpace(false);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, []);

  const down = (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 1 && !(event.button === 0 && pannable)) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    last.current = { x: event.clientX, y: event.clientY };
    setGrabbing(true);
  };
  const move = (event: PointerEvent<HTMLElement>) => {
    const from = last.current;
    if (!from) return;
    last.current = { x: event.clientX, y: event.clientY };
    onView((v) => panBy(v, event.clientX - from.x, event.clientY - from.y));
  };
  const up = () => {
    last.current = null;
    setGrabbing(false);
  };

  const width = device === "desktop" ? frame.w : DEVICE_WIDTHS[device];
  const drawing = isShapeTool(tool);
  const { bg, ink } = doc.theme.colors;
  const dots = (size: number, offset: number, color: string): CSSProperties => ({
    backgroundImage: `radial-gradient(circle, ${color} 1.3px, transparent 1.8px)`,
    backgroundSize: `${size}px ${size}px`,
    backgroundPosition: `${offset}px ${offset}px`,
  });
  return (
    <main
      ref={ref}
      aria-label="Workspace"
      // A click on the ground takes focus off a tool button, so the space bar pans instead of pressing it.
      tabIndex={-1}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      className={cn(
        "absolute inset-0 touch-none overflow-hidden bg-(--cv-ground) outline-none",
        !ready && "invisible",
      )}
      style={{
        cursor: pannable ? (grabbing ? "grabbing" : "grab") : drawing ? "crosshair" : undefined,
        backgroundImage: "radial-gradient(circle, var(--cv-gdot) 1.3px, transparent 1.8px)",
        backgroundSize: `${GRID * view.z}px ${GRID * view.z}px`,
        backgroundPosition: `${view.x - (GRID / 2) * view.z}px ${view.y - (GRID / 2) * view.z}px`,
      }}
    >
      <p
        className="pointer-events-none absolute text-[13px] font-semibold whitespace-nowrap text-(--cv-fg)"
        style={{ left: view.x, top: view.y - 22 }}
      >
        {pageName}
      </p>
      <div
        inert
        data-testid="page"
        className="absolute top-0 left-0 origin-top-left shadow-sm"
        style={{
          width,
          minHeight: MIN_PAGE_HEIGHT * Math.min(1, width / frame.w),
          transform: `translate(${view.x}px, ${view.y}px) scale(${view.z})`,
          background: bg,
        }}
      >
        {/* Inside the page: the theme's wrapper fills at least the screen, and must not cover the ground. */}
        <CanvasProviders doc={doc}>
          <FrameView doc={doc} frame={frame} editing />
        </CanvasProviders>
        {/* The grid shows on the page only while a shape is being drawn. */}
        {drawing && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={dots(GRID, -GRID / 2, "rgba(16, 19, 28, 0.28)")}
          />
        )}
      </div>
      {showHint && (
        <div
          className="pointer-events-none absolute flex -translate-x-1/2 flex-col items-center gap-2.5 p-7 text-center"
          style={{
            left: view.x + (width * view.z) / 2,
            top: view.y + 250 * view.z,
            width: 420,
            maxWidth: width * view.z,
            background: bg,
            color: ink,
          }}
        >
          <p className="text-2xl leading-tight font-medium tracking-tight text-balance">
            Pick a shape, then drag on the grid
          </p>
          <p
            className="text-[15px] leading-normal text-pretty"
            style={{ color: `color-mix(in srgb, ${ink} 72%, ${bg})` }}
          >
            A shape holds whatever you ask Claude to put in it. To place text, buttons and media
            yourself, use Add. Only what sits on this page goes live.
          </p>
        </div>
      )}
    </main>
  );
}
