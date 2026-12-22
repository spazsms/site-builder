import { Button } from "@site-builder/ui/components/button";
import { Minus, Plus } from "lucide-react";
import { MAX_ZOOM, MIN_ZOOM } from "./view";

/** Zoom out, the zoom (which fits the page when pressed) and zoom in. */
export function ZoomPanel({
  zoom,
  onStep,
  onFit,
}: {
  zoom: number;
  onStep: (direction: 1 | -1) => void;
  onFit: () => void;
}) {
  const percent = `${Math.round(zoom * 100)}%`;
  return (
    <div
      role="group"
      aria-label="Zoom"
      className="absolute right-4 bottom-4 z-10 flex h-11 items-center rounded-xl border bg-card px-1 text-card-foreground max-[900px]:hidden"
    >
      <Button
        variant="ghost"
        size="icon"
        aria-label="Zoom out"
        disabled={zoom <= MIN_ZOOM}
        onClick={() => onStep(-1)}
      >
        <Minus />
      </Button>
      <Button
        variant="ghost"
        aria-label={`Fit the page, now at ${percent}`}
        className="min-w-14 px-1.5 tabular-nums"
        onClick={onFit}
      >
        {percent}
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Zoom in"
        disabled={zoom >= MAX_ZOOM}
        onClick={() => onStep(1)}
      >
        <Plus />
      </Button>
    </div>
  );
}
