import {
  CanvasProviders,
  FrameView,
  itemAnchor,
  moveShape,
  resizeShape,
  shapeAnchor,
  snap,
  type SizeTemplate,
} from "@site-builder/canvas";
import type { Frame, Item, Shape, SiteDocument } from "@site-builder/schema";
import { cn } from "@site-builder/ui/lib/utils";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { textColour } from "./contrast";
import { ItemBar, type ItemActions } from "./item-bar";
import { TextEditor } from "./text-editor";
import { dropTarget, itemAt, moveItem, pageBox, resizeItem, type ItemKind } from "./items";
import {
  SelectionLayer,
  onScreen,
  type Corner,
  type Draft,
  type ItemDrag,
} from "./selection-layer";
import { inWindow } from "./bar-button";
import { ShapeBar } from "./shape-bar";
import {
  DRAG_MIN,
  drawnShape,
  freeShape,
  shapeAt,
  templateBox,
  type Box,
  type DrawnType,
  type Point,
} from "./shapes";
import { isShapeTool, type Tool } from "./tools";
import { panBy, toPage, wheelZoom, type View } from "./view";

export type Device = "desktop" | "tablet" | "phone";
/** How wide each device draws the page, in px. Desktop is the page's own width. */
export const DEVICE_WIDTHS = { tablet: 744, phone: 390 } as const;
/** The editor draws at least this much page, so there is room to draw on an empty one. */
export const MIN_PAGE_HEIGHT = 1200;
export const GRID = 24;
/** A press that moves less than this (screen px) is a click, not a drag. */
const CLICK_SLOP = 3;

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || target.closest("input, textarea, select, button, a") !== null);

type Gesture =
  | { kind: "pan"; last: Point }
  | { kind: "move"; start: Shape; from: Point; screen: Point; moved: boolean }
  | { kind: "resize"; start: Shape; corner: Corner; from: Point }
  | { kind: "item"; shape: Shape; start: Item; from: Point; screen: Point; moved: boolean }
  | { kind: "item-resize"; shape: Shape; start: Item; corner: Corner; from: Point }
  | { kind: "draw"; type: "rect" | "sphere" | "free"; from: Point; stroke: Point[] };

/** What the shape bar over the selection does. */
export interface ShapeActions {
  snapOn: boolean;
  onSnap: () => void;
  onPin: () => void;
  onDelete: () => void;
  /** Puts a new item in the shape. */
  onAdd: (kind: ItemKind) => void;
  /** Moves the shape one place in the paint order. */
  onStep: (step: 1 | -1) => void;
  /** The size templates for the selected shape, if it can have one. */
  size?: ComponentProps<typeof ShapeBar>["size"];
  /** The background of the shape: a colour, or null for none. `group` joins a drag of the picker into one step. */
  onFill: (fill: string | null, group?: string) => void;
}

/** Where an item that was dragged out of its shape is let go. */
export type ItemDrop = { shapeId: string } | null;

/**
 * The workspace: the dotted ground and the page as a board on it. Pan with the Pan tool, with the
 * space bar held, with the middle button or with the wheel; zoom with Ctrl or Cmd and the wheel.
 * The page is drawn by the same `FrameView` as the site and is inert: what is drawn is what is
 * published, and nothing on it can be followed or typed into while it is being edited. A layer
 * over it holds the selection; the shapes themselves are found by their place, not by their DOM.
 *
 * A drag is kept out of the document: the shape's own element is moved by custom properties and
 * the selection by React state, so a page of a hundred shapes is not drawn again for every pointer
 * move. The document changes once, on release, which is one step of undo.
 */
export function Board({
  doc,
  pageName,
  note,
  modal = false,
  frame,
  view,
  ready,
  onView,
  onSize,
  tool,
  device,
  showHint,
  armed = null,
  canEdit,
  selectedId,
  selectedItemId,
  editing: editingText,
  snapOn,
  actions,
  itemActions,
  onSelect,
  onSelectItem,
  onChange,
  onItemChange,
  onItemDrop,
  onItemDelete,
  onEditText,
  onTextCommit,
  onEndEdit,
  onDropFiles,
  onDraw,
}: {
  doc: SiteDocument;
  pageName: string;
  /** Said beside the name: what opens a modal, or how big it is. */
  note?: string;
  /** The frame is a modal: a box of its own size, not a page that grows. */
  modal?: boolean;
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
  /** A size template chosen for the shape tool: it follows the pointer as an outline and a click places it. */
  armed?: SizeTemplate | null;
  canEdit: boolean;
  selectedId: string | null;
  selectedItemId: string | null;
  /** The text item whose words are being edited in place. */
  editing: string | null;
  snapOn: boolean;
  actions: ShapeActions;
  itemActions: ItemActions;
  onSelect: (id: string | null) => void;
  onSelectItem: (shapeId: string, itemId: string) => void;
  /** A shape moved or resized: the whole shape, as it was left. One undo step. */
  onChange: (shape: Shape) => void;
  /** An item moved or resized inside its shape: the item, as it was left. One undo step. */
  onItemChange: (shapeId: string, item: Item) => void;
  /** An item let go outside its shape, in another shape or on the page: where, in px of the page. */
  onItemDrop: (shapeId: string, itemId: string, to: ItemDrop, box: Box) => void;
  onItemDelete: (shapeId: string, itemId: string) => void;
  /** Starts editing a text where it stands (a double click). */
  onEditText: (shapeId: string, itemId: string) => void;
  /** The words of a text, once editing it is over. */
  onTextCommit: (shapeId: string, item: Item, text: string) => void;
  onEndEdit: () => void;
  /** Files dropped on the page, at a point of it. */
  onDropFiles: (files: File[], at: Point) => void;
  /** A shape drawn. */
  onDraw: (type: DrawnType | "free", box: Box, points: [number, number][]) => void;
}) {
  const ref = useRef<HTMLElement>(null);
  const [space, setSpace] = useState(false);
  const [grabbing, setGrabbing] = useState(false);
  const gesture = useRef<Gesture | null>(null);
  // The selected shape while it is moved or resized, and the shape while it is drawn.
  const [live, setLive] = useState<Shape | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  // The selected item while it is resized or moved inside its shape, and an item dragged out of it.
  const [liveItem, setLiveItem] = useState<Item | null>(null);
  const [drag, setDrag] = useState<(ItemDrag & { to: ItemDrop }) | null>(null);
  const pannable = tool === "pan" || space;
  const editing = canEdit && device === "desktop";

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

  /** Puts a shape's place on its element at once, so a drag shows without drawing the page again. */
  const place = (shape: Shape) => {
    const el = document.getElementById(shapeAnchor(shape.id));
    if (!el) return;
    el.style.setProperty("--x", String(shape.x));
    el.style.setProperty("--y", String(shape.y));
    el.style.setProperty("--w", String(shape.w));
    el.style.setProperty("--h", String(shape.h));
  };

  /** The same for an item. `faded` marks one that is being carried off its shape. */
  const placeItem = (item: Item, faded = false) => {
    const el = document.getElementById(itemAnchor(item.id));
    if (!el) return;
    el.style.setProperty("--x", String(item.x));
    el.style.setProperty("--y", String(item.y));
    el.style.setProperty("--w", String(item.w));
    el.style.setProperty("--h", String(item.h));
    el.style.opacity = faded ? "0.3" : "";
  };

  const cancel = () => {
    const g = gesture.current;
    gesture.current = null;
    if (g && (g.kind === "move" || g.kind === "resize")) place(g.start);
    if (g && (g.kind === "item" || g.kind === "item-resize")) placeItem(g.start);
    setLiveItem(null);
    setDrag(null);
    setLive(null);
    setDraft(null);
    setGrabbing(false);
  };
  // Escape drops a drag as it was before it began.
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !gesture.current) return;
      event.stopPropagation();
      cancel();
    };
    window.addEventListener("keydown", escape, true);
    return () => window.removeEventListener("keydown", escape, true);
  });

  const local = (event: { clientX: number; clientY: number }): Point => {
    const rect = ref.current!.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };
  const capture = (event: ReactPointerEvent) => {
    try {
      ref.current?.setPointerCapture(event.pointerId);
    } catch {
      // No capture (a test, an old browser): the drag then ends when the pointer leaves.
    }
  };

  const down = (event: ReactPointerEvent<HTMLElement>) => {
    // React events cross portals: a popover or a menu opened from a bar is not part of the workspace.
    if (!ref.current?.contains(event.target as Node)) return;
    if (event.target instanceof Element && event.target.closest("[role='toolbar'], textarea")) {
      return;
    }
    if (event.button === 1 || (event.button === 0 && pannable)) {
      event.preventDefault();
      capture(event);
      gesture.current = { kind: "pan", last: { x: event.clientX, y: event.clientY } };
      setGrabbing(true);
      return;
    }
    if (event.button !== 0) return;
    const screen = local(event);
    const at = toPage(view, screen);
    if (tool === "select") {
      const hit = shapeAt(frame, at);
      // Inside the shape that is selected, an item is picked first; the shape's own place is what is left.
      const item = hit && hit.id === selectedId ? itemAt(hit, at) : null;
      if (hit && item) {
        onSelectItem(hit.id, item.id);
        if (editing) {
          capture(event);
          gesture.current = {
            kind: "item",
            shape: hit,
            start: item,
            from: at,
            screen,
            moved: false,
          };
        }
        return;
      }
      onSelect(hit?.id ?? null);
      // A finger has no space bar and no wheel: on the bare ground it moves the view.
      if (!hit && event.pointerType === "touch") {
        capture(event);
        gesture.current = { kind: "pan", last: { x: event.clientX, y: event.clientY } };
      } else if (hit && editing) {
        capture(event);
        gesture.current = { kind: "move", start: hit, from: at, screen, moved: false };
      }
    } else if (isShapeTool(tool) && editing) {
      event.preventDefault();
      capture(event);
      onSelect(null);
      gesture.current = { kind: "draw", type: tool, from: at, stroke: [at] };
    }
  };

  const startResize = (corner: Corner, event: ReactPointerEvent) => {
    const start = selected;
    if (!editing || !start) return;
    event.stopPropagation();
    event.preventDefault();
    capture(event);
    gesture.current = { kind: "resize", start, corner, from: toPage(view, local(event)) };
  };

  const startItemResize = (corner: Corner, event: ReactPointerEvent) => {
    const shape = stored;
    const start = shape?.items.find((item) => item.id === selectedItemId);
    if (!editing || !shape || !start) return;
    event.stopPropagation();
    event.preventDefault();
    capture(event);
    gesture.current = {
      kind: "item-resize",
      shape,
      start,
      corner,
      from: toPage(view, local(event)),
    };
  };

  /** The outline of the armed template, centred on the pointer, as a draft. */
  const showTemplate = (at: Point) => {
    if (!armed || (tool !== "rect" && tool !== "sphere")) return;
    setDraft({ type: tool, box: templateBox(frame, modal, at, armed, snapOn), points: [] });
  };

  const move = (event: ReactPointerEvent<HTMLElement>) => {
    const g = gesture.current;
    if (!g) {
      if (editing && armed) showTemplate(toPage(view, local(event)));
      return;
    }
    if (g.kind === "pan") {
      const last = g.last;
      g.last = { x: event.clientX, y: event.clientY };
      onView((v) => panBy(v, event.clientX - last.x, event.clientY - last.y));
      return;
    }
    const screen = local(event);
    const at = toPage(view, screen);
    if (g.kind === "move") {
      if (!g.moved && Math.hypot(screen.x - g.screen.x, screen.y - g.screen.y) < CLICK_SLOP) return;
      g.moved = true;
      const next = moveShape(g.start, at.x - g.from.x, at.y - g.from.y, snapOn);
      place(next);
      setLive(next);
    } else if (g.kind === "resize") {
      const next = resizeShape(g.start, g.corner, at.x - g.from.x, at.y - g.from.y, snapOn);
      place(next);
      setLive(next);
    } else if (g.kind === "item-resize") {
      const next = resizeItem(g.shape, g.start, g.corner, at.x - g.from.x, at.y - g.from.y, snapOn);
      placeItem(next);
      setLiveItem(next);
    } else if (g.kind === "item") {
      if (!g.moved && Math.hypot(screen.x - g.screen.x, screen.y - g.screen.y) < CLICK_SLOP) return;
      g.moved = true;
      const [dx, dy] = [at.x - g.from.x, at.y - g.from.y];
      const target = dropTarget(frame, g.shape, at);
      if (target.kind === "inside") {
        const next = moveItem(g.shape, g.start, dx, dy, snapOn);
        placeItem(next);
        setLiveItem(next);
        setDrag(null);
      } else {
        // Out of the shape the item follows the pointer; it is let go where it is shown.
        const home = pageBox(g.shape, g.start);
        const box = { ...home, x: snap(home.x + dx, snapOn), y: snap(home.y + dy, snapOn) };
        placeItem(g.start, true);
        setLiveItem(null);
        setDrag({
          box,
          into: target.kind === "shape" ? target.shape : null,
          toPage: target.kind === "page",
          to: target.kind === "shape" ? { shapeId: target.shape.id } : null,
        });
      }
    } else if (g.type === "free") {
      const last = g.stroke[g.stroke.length - 1]!;
      if (Math.hypot(at.x - last.x, at.y - last.y) > 6) {
        g.stroke.push(at);
        setDraft({
          type: "free",
          box: { x: 0, y: 0, w: 0, h: 0 },
          points: g.stroke.map((p) => [p.x, p.y]),
        });
      }
    } else {
      const x0 = snap(g.from.x, snapOn);
      const y0 = snap(g.from.y, snapOn);
      const x1 = snap(at.x, snapOn);
      const y1 = snap(at.y, snapOn);
      // A drag of 72 px or more both ways draws that box; a shorter one keeps the template's outline.
      if (armed && (Math.abs(at.x - g.from.x) < DRAG_MIN || Math.abs(at.y - g.from.y) < DRAG_MIN)) {
        return showTemplate(at);
      }
      const side = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      const [w, h] = g.type === "sphere" ? [side, side] : [Math.abs(x1 - x0), Math.abs(y1 - y0)];
      setDraft({
        type: g.type,
        box: { x: x1 < x0 ? x0 - w : x0, y: y1 < y0 ? y0 - h : y0, w, h },
        points: [],
      });
    }
  };

  const up = (event: ReactPointerEvent<HTMLElement>) => {
    const g = gesture.current;
    gesture.current = null;
    setGrabbing(false);
    if (!g || g.kind === "pan") return;
    if (g.kind === "move" || g.kind === "resize") {
      const done = live;
      setLive(null);
      if (done) onChange(done);
      return;
    }
    if (g.kind === "item" || g.kind === "item-resize") {
      const done = liveItem;
      const carried = drag;
      setLiveItem(null);
      setDrag(null);
      if (carried) {
        placeItem(g.start);
        onItemDrop(g.shape.id, g.start.id, carried.to, carried.box);
      } else if (done) onItemChange(g.shape.id, done);
      return;
    }
    setDraft(null);
    const at = toPage(view, local(event));
    if (g.type === "free") {
      const shape = freeShape(g.stroke, g.from, snapOn);
      const { points, ...box } = shape;
      onDraw("free", box, points);
    } else {
      const dragged =
        Math.abs(at.x - g.from.x) >= DRAG_MIN && Math.abs(at.y - g.from.y) >= DRAG_MIN;
      const box =
        armed && !dragged
          ? templateBox(frame, modal, at, armed, snapOn)
          : drawnShape(g.type, g.from, at, snapOn);
      onDraw(g.type, box, []);
    }
  };

  const width = modal || device === "desktop" ? frame.w : DEVICE_WIDTHS[device];
  const drawing = isShapeTool(tool);
  const { bg } = doc.theme.colors;
  const { ink } = doc.theme.colors;
  const dots = (size: number, offset: number, color: string): CSSProperties => ({
    backgroundImage: `radial-gradient(circle, ${color} 1.3px, transparent 1.8px)`,
    backgroundSize: `${size}px ${size}px`,
    backgroundPosition: `${offset}px ${offset}px`,
  });
  // Memoised: a drag changes this component's state, and the page must not be drawn again for it.
  const page = useMemo(
    () => (
      <CanvasProviders doc={doc}>
        <FrameView doc={doc} frame={frame} editing modal={modal} />
      </CanvasProviders>
    ),
    [doc, frame, modal],
  );
  const stored = frame.shapes.find((shape) => shape.id === selectedId) ?? null;
  const selected = live ?? stored;
  const storedItem = stored?.items.find((item) => item.id === selectedItemId) ?? null;
  const selectedItem = liveItem ?? storedItem;
  const busy = live || liveItem || drag;
  const textItem = editingText && storedItem?.type === "text" ? storedItem : null;
  const bar = selected && !busy && editing && tool === "select" ? onScreen(view, selected) : null;
  const itemBar =
    stored && selectedItem && !busy && editing && tool === "select"
      ? onScreen(view, pageBox(stored, selectedItem))
      : null;
  return (
    <main
      ref={ref}
      aria-label="Workspace"
      // A click on the ground takes focus off a tool button, so the space bar pans instead of pressing it.
      tabIndex={-1}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={cancel}
      onPointerLeave={() => !gesture.current && armed && setDraft(null)}
      onDoubleClick={(event) => {
        if (!editing || tool !== "select" || event.target instanceof HTMLTextAreaElement) return;
        const at = toPage(view, local(event));
        const hit = shapeAt(frame, at);
        const item = hit ? itemAt(hit, at) : null;
        if (hit && item?.type === "text") onEditText(hit.id, item.id);
      }}
      onDragOver={(event) => {
        // Only files: the studio has nothing else that can be dropped on the page.
        if (editing && event.dataTransfer.types.includes("Files")) event.preventDefault();
      }}
      onDrop={(event) => {
        if (!editing || event.dataTransfer.files.length === 0) return;
        event.preventDefault();
        onDropFiles([...event.dataTransfer.files], toPage(view, local(event)));
      }}
      className={cn(
        "absolute inset-0 touch-none overflow-hidden bg-(--cv-ground) outline-none",
        !ready && "invisible",
      )}
      style={{
        cursor: pannable
          ? grabbing
            ? "grabbing"
            : "grab"
          : drawing && editing
            ? "crosshair"
            : undefined,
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
        {note && <span className="ml-2.5 font-normal text-(--cv-muted)">{note}</span>}
      </p>
      <div
        inert
        data-testid="page"
        className="absolute top-0 left-0 origin-top-left shadow-sm"
        style={{
          width,
          ...(modal
            ? {
                height: frame.h,
                overflow: "hidden",
                borderRadius: Math.min(32, doc.theme.radius),
              }
            : { minHeight: MIN_PAGE_HEIGHT * Math.min(1, width / frame.w) }),
          transform: `translate(${view.x}px, ${view.y}px) scale(${view.z})`,
          background: bg,
        }}
      >
        {/* Inside the page: the theme's wrapper fills at least the screen, and must not cover the ground. */}
        {page}
        {/* The grid shows on the page only while a shape is being drawn. */}
        {(drawing || drag) && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={dots(GRID, -GRID / 2, "rgba(16, 19, 28, 0.28)")}
          />
        )}
      </div>
      {device === "desktop" && (
        <SelectionLayer
          frame={frame}
          view={view}
          selected={editing || selectedId ? selected : null}
          selectedItem={selectedItem}
          draft={draft}
          drag={drag}
          canEdit={editing}
          onResizeStart={startResize}
          onItemResizeStart={startItemResize}
          onItemDelete={(itemId) => selected && onItemDelete(selected.id, itemId)}
        />
      )}
      {bar && selected && !selectedItem && (
        <ShapeBar
          name={selected.name}
          pinned={selected.pinned}
          snapOn={actions.snapOn}
          onSnap={actions.onSnap}
          onPin={actions.onPin}
          onDelete={actions.onDelete}
          onAdd={actions.onAdd}
          layer={{
            at: frame.shapes.findIndex((shape) => shape.id === selected.id),
            count: frame.shapes.length,
            onStep: actions.onStep,
          }}
          fill={selected.fill}
          theme={doc.theme}
          onFill={actions.onFill}
          size={actions.size}
          style={{
            left: bar.left + bar.width / 2 - 100,
            // Above the shape unless that would reach the top controls, which take two rows when narrow.
            top: bar.top > 186 ? bar.top - 66 : bar.top + bar.height + 12,
            transform: `translateX(${inWindow(bar.left + bar.width / 2 - 100, "0px")})`,
          }}
        />
      )}
      {itemBar && selectedItem && (
        <ItemBar
          item={selectedItem}
          shape={stored!}
          theme={doc.theme}
          actions={itemActions}
          style={{
            // Centred over the item when there is room above it, else under it.
            left: itemBar.left + itemBar.width / 2,
            top: itemBar.top > 200 ? itemBar.top - 8 : itemBar.top + itemBar.height + 8,
            transform: `translate(var(--bar-x, ${inWindow(itemBar.left + itemBar.width / 2, "-50%")}), ${itemBar.top > 200 ? "-100%" : "0"})`,
          }}
        />
      )}
      {textItem && stored && (
        <TextEditor
          key={textItem.id}
          item={textItem}
          box={onScreen(view, pageBox(stored, textItem))}
          zoom={view.z}
          colour={textColour(textItem, stored, doc.theme)}
          theme={doc.theme}
          onCommit={(text) => onTextCommit(stored.id, textItem, text)}
          onEnd={onEndEdit}
        />
      )}
      {draft && armed && draft.type !== "free" && (
        <p
          aria-hidden="true"
          className="pointer-events-none absolute rounded-md bg-[#2a3cff] px-2 py-0.5 text-[13px] whitespace-nowrap text-white"
          style={{
            left: view.x + draft.box.x * view.z,
            top: view.y + (draft.box.y + draft.box.h) * view.z + 8,
          }}
        >
          {draft.box.w} by {draft.box.h}
        </p>
      )}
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
