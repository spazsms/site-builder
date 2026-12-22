import { Button } from "@site-builder/ui/components/button";
import { cn } from "@site-builder/ui/lib/utils";
import { Move, MousePointer2 } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { FreeFormIcon, RectangleIcon, SphereIcon } from "./icons";
import { SHAPE_TOOLS, type Tool } from "./tools";

const SHAPE_LABELS: Record<(typeof SHAPE_TOOLS)[number], { label: string; icon: ReactNode }> = {
  rect: { label: "Rectangle", icon: <RectangleIcon /> },
  sphere: { label: "Sphere", icon: <SphereIcon /> },
  free: { label: "Free form", icon: <FreeFormIcon /> },
};

function ToolButton({
  on,
  narrow,
  children,
  ...props
}: { on: boolean; narrow?: boolean } & ComponentProps<typeof Button>) {
  return (
    <Button
      variant="ghost"
      aria-pressed={on}
      className={cn(
        "h-[60px] flex-col gap-[5px] rounded-[10px] p-0 text-xs font-medium text-primary-foreground hover:bg-(--cv-barsoft) hover:text-primary-foreground focus-visible:ring-primary-foreground",
        narrow ? "w-[52px]" : "w-[76px]",
        on && "bg-(--cv-sig) text-(--cv-sigfg) hover:bg-(--cv-sig) hover:text-(--cv-sigfg)",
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
  canDraw,
}: {
  tool: Tool;
  onTool: (tool: Tool) => void;
  canDraw: boolean;
}) {
  return (
    <div
      role="toolbar"
      aria-label="Tools"
      className="absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-0.5 rounded-[14px] bg-primary p-[5px] text-primary-foreground"
    >
      <ToolButton narrow on={tool === "select"} onClick={() => onTool("select")}>
        <MousePointer2 className="size-[22px]!" strokeWidth={1.6} />
        Select
      </ToolButton>
      <ToolButton narrow on={tool === "pan"} onClick={() => onTool("pan")}>
        <Move className="size-[22px]!" strokeWidth={1.6} />
        Pan
      </ToolButton>
      {canDraw && (
        <>
          <span aria-hidden="true" className="mx-1 h-9 w-px bg-(--cv-barsoft)" />
          {SHAPE_TOOLS.map((name) => (
            <ToolButton key={name} on={tool === name} onClick={() => onTool(name)}>
              {SHAPE_LABELS[name].icon}
              {SHAPE_LABELS[name].label}
            </ToolButton>
          ))}
        </>
      )}
    </div>
  );
}
