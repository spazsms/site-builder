import { Button } from "@site-builder/ui/components/button";
import { cn } from "@site-builder/ui/lib/utils";
import {
  Box,
  FileText,
  Film,
  Mail,
  ImageIcon,
  RectangleHorizontal,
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

export const Divider = () => <span aria-hidden="true" className="mx-1 h-9 w-px bg-border" />;
