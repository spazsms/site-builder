import type { Shape, SiteDocument } from "@site-builder/schema";
import { Button } from "@site-builder/ui/components/button";
import { Popover, PopoverContent, PopoverTrigger } from "@site-builder/ui/components/popover";
import { cn } from "@site-builder/ui/lib/utils";
import { SquareSlash } from "lucide-react";
import { BarButton } from "./bar-button";

/** The seven swatches of the design: white, the site's ink and accent, and four soft colours. */
export const fillSwatches = (theme: SiteDocument["theme"]) => [
  "#ffffff",
  theme.colors.ink,
  theme.colors.accent,
  "#c9d2ff",
  "#f3d3c4",
  "#e7d9a8",
  "#2f6b4f",
];

const same = (a: string | null, b: string) => a !== null && a.toLowerCase() === b.toLowerCase();

/**
 * The Fill button of a shape's bar, and the Background popover it opens: Transparent, seven
 * swatches and any colour. The colour picker changes as it is dragged, in one undo step.
 */
export function FillPopover({
  fill,
  theme,
  onFill,
}: {
  fill: Shape["fill"];
  theme: SiteDocument["theme"];
  onFill: (fill: string | null, group?: string) => void;
}) {
  const swatches = fillSwatches(theme);
  const chip =
    fill === "match"
      ? `color-mix(in oklab, ${theme.colors.accent} 22%, ${theme.colors.bg})`
      : (fill ?? undefined);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <BarButton title="Background colour of this shape">
          {fill === null ? (
            <SquareSlash className="size-[18px]" />
          ) : (
            <span
              aria-hidden="true"
              className="size-4 rounded-[5px] border border-foreground"
              style={{ background: chip }}
            />
          )}
          Fill
        </BarButton>
      </PopoverTrigger>
      <PopoverContent role="group" aria-label="Background" className="grid w-72 gap-2.5 p-3.5">
        <div className="flex items-center justify-between">
          <span className="font-medium">Background</span>
          <Button
            variant="ghost"
            size="sm"
            aria-pressed={fill === null}
            onClick={() => onFill(null)}
            className={cn(fill === null && "bg-accent")}
          >
            Transparent
          </Button>
        </div>
        <div className="flex items-center gap-1.5">
          {swatches.map((hex) => (
            <button
              key={hex}
              type="button"
              aria-label={`Background ${hex.toUpperCase()}`}
              aria-pressed={same(fill === "match" ? null : fill, hex)}
              title={hex.toUpperCase()}
              onClick={() => onFill(hex)}
              className={cn(
                "size-[26px] shrink-0 rounded-[7px] border outline-none focus-visible:ring-2 focus-visible:ring-(--cv-sig)",
                same(fill === "match" ? null : fill, hex) && "ring-2 ring-(--cv-sig)",
              )}
              style={{ background: hex }}
            />
          ))}
          <input
            type="color"
            aria-label="Any colour"
            title="Any colour"
            value={fill && fill !== "match" ? fill : "#ffffff"}
            onChange={(event) => onFill(event.target.value.toLowerCase(), "fill")}
            className="ml-auto size-[34px] shrink-0 cursor-pointer rounded-lg border bg-transparent p-1"
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}
