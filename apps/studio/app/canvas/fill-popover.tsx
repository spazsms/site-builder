import type { Shape, SiteDocument } from "@site-builder/schema";
import { Button } from "@site-builder/ui/components/button";
import { Popover, PopoverContent, PopoverTrigger } from "@site-builder/ui/components/popover";
import { cn } from "@site-builder/ui/lib/utils";
import { Input } from "@site-builder/ui/components/input";
import { Label } from "@site-builder/ui/components/label";
import { SquareSlash } from "lucide-react";
import { useId, useState } from "react";
import { BarButton } from "./bar-button";

/** White, the site's ink and accent, the design's four soft colours, then greys and strong ones. */
export const fillSwatches = (theme: SiteDocument["theme"]) => [
  "#ffffff",
  theme.colors.ink,
  theme.colors.accent,
  "#c9d2ff",
  "#f3d3c4",
  "#e7d9a8",
  "#2f6b4f",
  "#f4f4f5",
  "#a1a1aa",
  "#52525b",
  "#dc2626",
  "#ea580c",
  "#facc15",
  "#16a34a",
  "#0d9488",
  "#1d4ed8",
  "#7c3aed",
  "#db2777",
];

const same = (a: string | null, b: string) => a !== null && a.toLowerCase() === b.toLowerCase();

/** A colour typed as its hex code, with or without the `#`: it applies once all six are there. */
function HexField({ value, onColour }: { value: string; onColour: (hex: string) => void }) {
  const id = useId();
  // What is being typed; null shows the colour there is.
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <div className="flex items-center gap-2">
      <Label htmlFor={id} className="shrink-0">
        Hex code
      </Label>
      <Input
        id={id}
        value={typed ?? value}
        placeholder="#2563eb"
        maxLength={7}
        spellCheck={false}
        className="h-8 font-mono"
        onChange={(event) => {
          setTyped(event.target.value);
          const hex = /^#?([0-9a-f]{6})$/i.exec(event.target.value.trim())?.[1];
          if (hex) onColour(`#${hex.toLowerCase()}`);
        }}
        onBlur={() => setTyped(null)}
      />
    </div>
  );
}

/**
 * The Fill button of a shape's bar, and the Background popover it opens: Transparent, swatches,
 * any colour and its hex code. The colour picker changes as it is dragged, in one undo step.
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
  // The site's own colours may repeat one of the others.
  const swatches = [...new Set(fillSwatches(theme).map((hex) => hex.toLowerCase()))];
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
        <div className="grid grid-cols-6 justify-items-center gap-1.5">
          {swatches.map((hex) => (
            <button
              key={hex}
              type="button"
              aria-label={`Background ${hex.toUpperCase()}`}
              aria-pressed={same(fill === "match" ? null : fill, hex)}
              title={hex.toUpperCase()}
              onClick={() => onFill(hex)}
              className={cn(
                "size-[30px] shrink-0 rounded-[7px] border outline-none focus-visible:ring-2 focus-visible:ring-(--cv-sig)",
                same(fill === "match" ? null : fill, hex) && "ring-2 ring-(--cv-sig)",
              )}
              style={{ background: hex }}
            />
          ))}
        </div>
        <div className="flex items-center justify-between gap-2">
          <HexField
            value={fill && fill !== "match" ? fill : ""}
            onColour={(hex) => onFill(hex, "fill")}
          />
          <input
            type="color"
            aria-label="Any colour"
            title="Any colour"
            value={fill && fill !== "match" ? fill : "#ffffff"}
            onChange={(event) => onFill(event.target.value.toLowerCase(), "fill")}
            className="size-[34px] shrink-0 cursor-pointer rounded-lg border bg-transparent p-1"
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}
