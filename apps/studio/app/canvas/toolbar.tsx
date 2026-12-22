import { Button } from "@site-builder/ui/components/button";
import { cn } from "@site-builder/ui/lib/utils";
import { LayoutTemplate, Move, MousePointer2, Plus } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@site-builder/ui/components/dropdown-menu";
import { ITEM_ICON } from "./bar-button";
import { FreeFormIcon, RectangleIcon, SphereIcon } from "./icons";
import { ITEM_KINDS, type ItemKind } from "./items";
import { SHAPE_TOOLS, type Tool } from "./tools";

const SHAPE_LABELS: Record<(typeof SHAPE_TOOLS)[number], { label: string; icon: ReactNode }> = {
  rect: { label: "Rectangle", icon: <RectangleIcon /> },
  sphere: { label: "Sphere", icon: <SphereIcon /> },
  free: { label: "Free form", icon: <FreeFormIcon /> },
};

function ToolButton({
  on,
  narrow,
  className,
  children,
  ...props
}: { on?: boolean; narrow?: boolean } & ComponentProps<typeof Button>) {
  return (
    <Button
      variant="ghost"
      aria-pressed={on}
      className={cn(
        "h-[60px] flex-col gap-[5px] rounded-[10px] p-0 text-xs font-medium text-primary-foreground hover:bg-(--cv-barsoft) hover:text-primary-foreground focus-visible:ring-primary-foreground",
        narrow ? "w-[52px] max-[900px]:w-11" : "w-[76px] max-[900px]:w-[68px]",
        on && "bg-(--cv-sig) text-(--cv-sigfg) hover:bg-(--cv-sig) hover:text-(--cv-sigfg)",
        className,
      )}
      {...props}
    >
      {children}
    </Button>
  );
}

/**
 * The tools along the bottom. Select and Pan are for everyone, a viewer too; the shapes are drawn
 * only by a role that may edit, so a viewer is not shown tools that would do nothing.
 */
export function Toolbar({
  tool,
  onTool,
  onAdd,
  onTemplates,
  canDraw,
}: {
  tool: Tool;
  /** `keyboard`: the tool was pressed with Enter or Space, which draws its default size for you. */
  onTool: (tool: Tool, keyboard: boolean) => void;
  /** Puts an item of this kind in the selected shape, or on the page when none is selected. */
  onAdd: (kind: ItemKind) => void;
  onTemplates: () => void;
  canDraw: boolean;
}) {
  return (
    <div
      role="toolbar"
      aria-label="Tools"
      className="absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-0.5 rounded-[14px] bg-primary p-[5px] text-primary-foreground max-[900px]:right-2 max-[900px]:left-2 max-[900px]:translate-x-0 max-[900px]:overflow-x-auto max-[900px]:[&>*]:shrink-0"
    >
      <ToolButton
        narrow
        on={tool === "select"}
        onClick={(event) => onTool("select", event.detail === 0)}
      >
        <MousePointer2 className="size-[22px]!" strokeWidth={1.6} />
        Select
      </ToolButton>
      <ToolButton
        narrow
        className="max-[900px]:hidden"
        on={tool === "pan"}
        onClick={(event) => onTool("pan", event.detail === 0)}
      >
        <Move className="size-[22px]!" strokeWidth={1.6} />
        Pan
      </ToolButton>
      {canDraw && (
        <>
          <span aria-hidden="true" className="mx-1 h-9 w-px bg-(--cv-barsoft)" />
          {SHAPE_TOOLS.map((name) => (
            <ToolButton
              key={name}
              on={tool === name}
              onClick={(event) => onTool(name, event.detail === 0)}
            >
              {SHAPE_LABELS[name].icon}
              {SHAPE_LABELS[name].label}
            </ToolButton>
          ))}
          <span aria-hidden="true" className="mx-1 h-9 w-px bg-(--cv-barsoft)" />
          {/* Not modal: a modal menu hides the rest from a screen reader but leaves it focusable. */}
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <ToolButton>
                <Plus className="size-[22px]!" strokeWidth={1.6} />
                Add
              </ToolButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="center" sideOffset={12}>
              {ITEM_KINDS.map(({ type, label }) => {
                const Icon = ITEM_ICON[type];
                return (
                  <DropdownMenuItem key={type} onSelect={() => onAdd(type)}>
                    <Icon aria-hidden="true" />
                    {label}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
          <ToolButton onClick={onTemplates}>
            <LayoutTemplate className="size-[22px]!" strokeWidth={1.6} />
            Templates
          </ToolButton>
        </>
      )}
    </div>
  );
}
