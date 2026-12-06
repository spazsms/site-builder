import { blockLabels, viewpointsOf } from "@site-builder/blocks";
import type { Section } from "@site-builder/schema";
import { Button } from "@site-builder/ui/components/button";
import { cn } from "@site-builder/ui/lib/utils";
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
import { Copy, GripVertical, Trash2 } from "lucide-react";

const labelOf = (section: Section) => blockLabels[section.type] ?? section.type;

function SectionRow({
  section,
  selected,
  viewpoint,
  onSelect,
  onSelectViewpoint,
  readOnly,
  onDuplicate,
  onRemove,
}: {
  section: Section;
  selected: boolean;
  viewpoint: number | null;
  onSelect: () => void;
  onSelectViewpoint: (index: number) => void;
  readOnly: boolean;
  onDuplicate: () => void;
  onRemove: () => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: section.id, disabled: readOnly });
  const stops = selected ? viewpointsOf(section) : [];
  const label = labelOf(section);
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        "rounded-lg",
        selected && "border border-selection bg-selection-tint p-1",
        isDragging && "relative z-10 bg-card shadow-md",
      )}
    >
      <div className="flex items-center gap-0.5">
        {/* dnd-kit gives the handle role, tabindex and the keyboard instructions. */}
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={`Reorder ${label}`}
          disabled={readOnly}
          className="flex size-7 shrink-0 cursor-grab disabled:cursor-not-allowed disabled:opacity-50 touch-none items-center justify-center rounded-md text-muted-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-selection focus-visible:outline-none"
        >
          <GripVertical className="size-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-current={selected ? "true" : undefined}
          aria-expanded={stops.length > 0 ? true : undefined}
          onClick={onSelect}
          className={cn(
            "flex min-w-0 flex-1 items-center rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted",
            selected && "font-semibold text-selection-strong hover:bg-selection-row",
          )}
        >
          <span className="truncate">{label}</span>
        </button>
        {selected && (
          <>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Duplicate ${label}`}
              disabled={readOnly}
              onClick={onDuplicate}
            >
              <Copy />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Delete ${label}`}
              disabled={readOnly}
              onClick={onRemove}
            >
              <Trash2 />
            </Button>
          </>
        )}
      </div>
      {stops.length > 0 && (
        <ul className="grid gap-0.5 pb-0.5">
          {stops.map((stop, index) => (
            <li key={index}>
              <button
                type="button"
                aria-current={viewpoint === index ? "true" : undefined}
                onClick={() => onSelectViewpoint(index)}
                className={cn(
                  "w-full rounded-md py-1 pr-2 pl-9 text-left text-[13px] hover:bg-selection-row",
                  viewpoint === index && "bg-selection-row font-medium",
                )}
              >
                {index + 1}. {stop.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

/**
 * The sections of a page as a sortable list. Drag the handle, or focus it and press Space, move
 * with the arrow keys, and press Space again to drop (Escape cancels). The selected section can be
 * duplicated or deleted; the editor's undo brings a deleted one back.
 */
export function SectionTree({
  sections,
  sectionId,
  viewpoint,
  readOnly = false,
  onSelectSection,
  onSelectViewpoint,
  onMove,
  onDuplicate,
  onRemove,
}: {
  sections: Section[];
  sectionId: string | null;
  viewpoint: number | null;
  /** A role that may not reorder, duplicate or delete: the handle and buttons are disabled. */
  readOnly?: boolean;
  onSelectSection: (sectionId: string) => void;
  onSelectViewpoint: (index: number) => void;
  onMove: (from: number, to: number) => void;
  onDuplicate: (sectionId: string) => void;
  onRemove: (sectionId: string) => void;
}) {
  const sensors = useSensors(
    // A small distance, so a click on the handle is not a drag.
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const byId = (id: string | number) => sections.find((s) => s.id === id);
  const name = (id: string | number) => {
    const section = byId(id);
    return section ? labelOf(section) : "section";
  };
  const position = (id: string | number | undefined) => {
    const index = sections.findIndex((s) => s.id === id);
    return `position ${index + 1} of ${sections.length}`;
  };
  // The defaults would read out ids such as "scene-orbit-1f3a9c2e".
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
    const from = sections.findIndex((s) => s.id === active.id);
    const to = sections.findIndex((s) => s.id === over.id);
    if (from !== -1 && to !== -1) onMove(from, to);
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={onDragEnd}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable:
            "To reorder, press Space or Enter, move with the up and down arrow keys, then press Space or Enter to drop. Press Escape to cancel.",
        },
      }}
    >
      <SortableContext items={sections.map((s) => s.id)} strategy={verticalListSortingStrategy}>
        <ul className="grid gap-0.5">
          {sections.map((section) => (
            <SectionRow
              key={section.id}
              section={section}
              selected={section.id === sectionId}
              viewpoint={viewpoint}
              readOnly={readOnly}
              onSelect={() => onSelectSection(section.id)}
              onSelectViewpoint={onSelectViewpoint}
              onDuplicate={() => onDuplicate(section.id)}
              onRemove={() => onRemove(section.id)}
            />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}
