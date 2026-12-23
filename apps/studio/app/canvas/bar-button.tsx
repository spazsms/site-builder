import { Button } from "@site-builder/ui/components/button";
import { cn } from "@site-builder/ui/lib/utils";
import {
  Box,
  BringToFront,
  FileText,
  Film,
  Mail,
  ImageIcon,
  RectangleHorizontal,
  SendToBack,
  Type,
  Video,
  type LucideIcon,
} from "lucide-react";
import type { ComponentProps } from "react";
import type { ItemKind } from "./items";

/** One button of a bar over the selection: an icon over its name, lit while it is on. */
export function BarButton({
  on,
  className,
  ...props
}: { on?: boolean } & ComponentProps<typeof Button>) {
  return (
    <Button
      variant="ghost"
      aria-pressed={on}
      className={cn(
        "h-[50px] min-w-[54px] flex-col gap-[3px] rounded-lg px-2 text-xs font-normal",
        on && "text-(--cv-sig)",
        className,
      )}
      {...props}
    />
  );
}

export const ITEM_ICON: Record<ItemKind, LucideIcon> = {
  text: Type,
  button: RectangleHorizontal,
  image: ImageIcon,
  video: Video,
  gif: Film,
  pdf: FileText,
  object: Box,
  field: Mail,
};

/**
 * How far a bar at `x` px of the workspace moves sideways to stay in the window: from `rest`, but
 * never past either edge. The workspace is the window's width.
 */
export const inWindow = (x: number, rest: "0px" | "-50%") =>
  `max(${8 - x}px, min(${rest}, calc(100vw - ${x + 8}px - 100%)))`;

/** Moves what is selected one place in the paint order: `at` 0 is at the back. */
export function LayerButtons({
  at,
  count,
  onStep,
}: {
  at: number;
  count: number;
  onStep: (step: 1 | -1) => void;
}) {
  return (
    <>
      <BarButton disabled={at >= count - 1} onClick={() => onStep(1)} title="Bring forward">
        <BringToFront className="size-[18px]" />
        Forward
      </BarButton>
      <BarButton disabled={at <= 0} onClick={() => onStep(-1)} title="Send backward">
        <SendToBack className="size-[18px]" />
        Backward
      </BarButton>
    </>
  );
}

export const Divider = () => <span aria-hidden="true" className="mx-1 h-9 w-px bg-border" />;
