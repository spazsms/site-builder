import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { isOnFrame } from "@site-builder/canvas";
import type { Frame, Shape, SiteDocument } from "@site-builder/schema";
import { Button } from "@site-builder/ui/components/button";
import { cn } from "@site-builder/ui/lib/utils";
import {
  AppWindow,
  Circle,
  FileText,
  Globe,
  GripVertical,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Spline,
  Square,
} from "lucide-react";
import { memo, type ReactNode } from "react";
import { ITEM_ICON } from "./bar-button";
import { itemLabel, type ItemKind } from "./items";

const SHAPE_ICON: Record<Shape["type"], ReactNode> = {
  rect: <Square />,
  sphere: <Globe />,
  free: <Spline />,
  sketch: <Spline />,
  loose: <Circle className="fill-current" />,
};

export const pageLabel = (path: string) => (path === "/" ? "Home" : path);
const nameOf = (shape: Shape) => shape.name || shape.type;

const ShapeRow = memo(function ShapeRow({
  shape,
  frame,
  selected,
  selectedItemId,
  readOnly,
  onSelect,
  onSelectItem,
  onTogglePin,
}: {
  shape: Shape;
  frame: Frame;
  selected: boolean;
  /** Passed to the selected shape only, so the other rows are not drawn again when an item is picked. */
  selectedItemId: string | null;
  onSelectItem: (shapeId: string, itemId: string) => void;
  readOnly: boolean;
  onSelect: (id: string) => void;
  onTogglePin: (id: string) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: shape.id, disabled: readOnly });
  // A shape off the page is a draft: it stays in the document but is not on the site.
  const draft = !isOnFrame(shape, frame, true);
  const name = nameOf(shape);
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        "group/row relative flex flex-wrap items-center rounded-lg [&_svg]:size-4 [&_svg]:shrink-0",
        selected && "bg-accent",
        isDragging && "relative z-10 bg-card shadow-md",
      )}
    >
      {/* dnd-kit gives the handle role, tabindex and the keyboard instructions. */}
      {!readOnly && (
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={`Reorder ${name}`}
          className="absolute top-1.5 -left-1.5 z-10 flex size-6 shrink-0 cursor-grab touch-none items-center justify-center rounded-md bg-card text-muted-foreground opacity-0 group-focus-within/row:opacity-100 group-hover/row:opacity-100 focus-visible:ring-2 focus-visible:ring-(--cv-sig) focus-visible:outline-none"
        >
          <GripVertical />
        </button>
      )}
      <button
        type="button"
        aria-pressed={selected}
        onClick={() => onSelect(shape.id)}
        className="flex h-9 min-w-0 flex-1 items-center gap-2.5 rounded-lg pr-1 pl-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-(--cv-sig)"
      >
        {SHAPE_ICON[shape.type]}
        <span className="truncate">{name}</span>
        {draft && <span className="ml-auto text-[13px] text-muted-foreground">Draft</span>}
      </button>
      {!draft && (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-pressed={shape.pinned}
          aria-label={
            shape.pinned
              ? `${name} is pinned. Make it float.`
              : `${name} floats. Pin it to the page.`
          }
          disabled={readOnly}
          onClick={() => onTogglePin(shape.id)}
          className={cn(shape.pinned ? "text-muted-foreground" : "text-(--cv-sig)")}
        >
          {shape.pinned ? <Pin className="fill-current" /> : <PinOff />}
        </Button>
      )}
      {/* What is in the selected shape: the way to an item for a keyboard, and the layers inside it. */}
      {selected && shape.items.length > 0 && (
        <ul aria-label={`In ${name}`} className="mb-1 flex w-full flex-col gap-0.5 pl-7">
          {shape.items.map((item) => {
            const Icon = ITEM_ICON[item.type as ItemKind];
            return (
              <li key={item.id}>
                <button
                  type="button"
                  aria-pressed={item.id === selectedItemId}
                  onClick={() => onSelectItem(shape.id, item.id)}
                  className={cn(
                    "flex h-8 w-full min-w-0 items-center gap-2 rounded-md px-2 text-left text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-(--cv-sig)",
                    item.id === selectedItemId ? "bg-accent font-medium" : "text-muted-foreground",
                  )}
                >
                  {Icon && <Icon />}
                  <span className="truncate">{itemLabel(item)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
});

/** The pages of the site, and the shapes on the open page, in paint order (the last is on top). */
export function PagesPanel({
  doc,
  pageId,
  modalId = null,
  frame,
  selectedId,
  selectedItemId,
  readOnly,
  canStructure = false,
  onSelectPage,
  onSelectModal = () => {},
  onAddPage,
  onSettings,
  onSelectShape,
  onSelectItem,
  onTogglePin,
  onReorder,
}: {
  doc: SiteDocument;
  pageId: string;
  /** The open modal. Its page stays `pageId`; the list marks the modal instead. */
  modalId?: string | null;
  frame: Frame;
  selectedId: string | null;
  selectedItemId: string | null;
  /** A role that may not edit: the rows only select. */
  readOnly: boolean;
  /** A role that may add, change and delete pages and modals. */
  canStructure?: boolean;
  onSelectPage: (id: string) => void;
  onSelectModal?: (id: string) => void;
  /** Opens "What kind of page is this?". */
  onAddPage?: () => void;
  /** Opens the settings of the open page or modal. */
  onSettings?: () => void;
  onSelectShape: (id: string) => void;
  onSelectItem: (shapeId: string, itemId: string) => void;
  onTogglePin: (id: string) => void;
  onReorder: (from: number, to: number) => void;
}) {
  const { shapes } = frame;
  const sensors = useSensors(
    // A small distance, so a click on the handle is not a drag.
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const name = (id: string | number) => {
    const shape = shapes.find((s) => s.id === id);
    return shape ? nameOf(shape) : "shape";
  };
  const position = (id: string | number | undefined) =>
    `position ${shapes.findIndex((s) => s.id === id) + 1} of ${shapes.length}`;
  // The defaults would read out ids such as "s-1f3a9c2e".
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${name(active.id)}, at ${position(active.id)}.`,
    onDragOver: ({ active, over }) =>
      over ? `${name(active.id)} is over ${position(over.id)}.` : undefined,
    onDragEnd: ({ active, over }) =>
      `${name(active.id)} was dropped at ${position(over?.id ?? active.id)}.`,
    onDragCancel: ({ active }) => `Moving ${name(active.id)} was cancelled.`,
  };
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = shapes.findIndex((s) => s.id === active.id);
    const to = shapes.findIndex((s) => s.id === over.id);
    if (from !== -1 && to !== -1) onReorder(from, to);
  };
  return (
    <nav
      aria-label="Pages and shapes"
      className="absolute top-[76px] left-4 z-10 flex max-h-[calc(100%-190px)] w-56 flex-col gap-0.5 overflow-y-auto rounded-xl border bg-card p-2 text-card-foreground max-[900px]:hidden"
    >
      <div className="flex items-center justify-between pr-1">
        <h2 className="px-2.5 pt-1 pb-0.5 text-[13px] font-medium text-muted-foreground">Pages</h2>
        {canStructure && onAddPage && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Add a page or modal"
            onClick={onAddPage}
          >
            <Plus />
          </Button>
        )}
      </div>
      <ul className="flex flex-col gap-0.5">
        {doc.pages.map((page) => {
          const open = page.id === pageId && !modalId;
          return (
            <li key={page.id} className="flex items-center gap-0.5">
              <Button
                variant="ghost"
                aria-current={open ? "page" : undefined}
                onClick={() => onSelectPage(page.id)}
                className={cn(
                  "h-9 min-w-0 flex-1 justify-start gap-2.5 px-2.5 font-normal",
                  open && "bg-accent font-medium",
                )}
              >
                <FileText />
                <span className="truncate">{pageLabel(page.path)}</span>
                <span className="ml-auto text-xs text-muted-foreground">{page.path}</span>
              </Button>
              {open && canStructure && onSettings && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Page settings"
                  onClick={onSettings}
                >
                  <Pencil />
                </Button>
              )}
            </li>
          );
        })}
        {doc.modals.map((modal) => {
          const open = modal.id === modalId;
          return (
            <li key={modal.id} className="flex items-center gap-0.5">
              <Button
                variant="ghost"
                aria-current={open ? "page" : undefined}
                onClick={() => onSelectModal(modal.id)}
                className={cn(
                  "h-9 min-w-0 flex-1 justify-start gap-2.5 px-2.5 font-normal",
                  open && "bg-accent font-medium",
                )}
              >
                <AppWindow />
                <span className="truncate">{modal.name || "Untitled modal"}</span>
                <span className="ml-auto text-xs text-muted-foreground">Modal</span>
              </Button>
              {open && canStructure && onSettings && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Modal settings"
                  onClick={onSettings}
                >
                  <Pencil />
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      {/* The list keeps the order of the document, which is the paint order. */}
      <h2 className="mt-3 px-2.5 pb-0.5 text-[13px] font-medium text-muted-foreground">
        {modalId ? "In this modal" : "On this page"}
      </h2>
      {shapes.length === 0 ? (
        <p className="px-2.5 pb-2 text-muted-foreground">Nothing here yet.</p>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={onDragEnd}
          accessibility={{
            announcements,
            screenReaderInstructions: {
              draggable:
                "To pick up a shape, press space. Move it with the arrow keys, then press space to drop it, or escape to cancel. The last shape is on top.",
            },
          }}
        >
          <SortableContext items={shapes.map((s) => s.id)} strategy={verticalListSortingStrategy}>
            <ul className="flex flex-col gap-0.5">
              {shapes.map((shape) => (
                <ShapeRow
                  key={shape.id}
                  shape={shape}
                  frame={frame}
                  selected={shape.id === selectedId}
                  selectedItemId={shape.id === selectedId ? selectedItemId : null}
                  readOnly={readOnly}
                  onSelect={onSelectShape}
                  onSelectItem={onSelectItem}
                  onTogglePin={onTogglePin}
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      )}
    </nav>
  );
}
