import { FieldForm, type Hints } from "@site-builder/editor-kit";
import { Button } from "@site-builder/ui/components/button";
import { ArrowLeft, ArrowRight, Camera, ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import { useState } from "react";
import type { z } from "zod";

/**
 * The selected viewpoint of a scene block: name, card text and side, and its camera numbers, with
 * Recapture to take the camera from the preview. One viewpoint at a time, as in the design; the
 * previous and next buttons move the studio's selection, so the tree and scrubber follow.
 */
export function ViewpointCard({
  index,
  count,
  value,
  schema,
  hints,
  onSelect,
  onChange,
  onMove,
  onDelete,
  onRecapture,
}: {
  index: number;
  count: number;
  /** The viewpoint's own props. */
  value: unknown;
  schema: z.ZodType;
  hints: Hints;
  onSelect: (index: number) => void;
  onChange: (value: unknown, group: string) => void;
  onMove: (to: number) => void;
  onDelete: () => void;
  /** Resolves false if the preview did not answer. */
  onRecapture: () => Promise<boolean>;
}) {
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const label = (value as { label?: string } | null)?.label;

  return (
    <section
      aria-label={`Viewpoint ${index + 1}`}
      className="grid gap-3 rounded-lg border bg-card p-3"
    >
      <header className="flex items-center justify-between gap-2">
        <h3 className="min-w-0 truncate text-sm font-semibold">
          Viewpoint {index + 1}
          {label ? ` · ${label}` : ""}
        </h3>
        <div className="flex shrink-0 items-center">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Previous viewpoint"
            disabled={index === 0}
            onClick={() => onSelect(index - 1)}
          >
            <ChevronLeft />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Next viewpoint"
            disabled={index >= count - 1}
            onClick={() => onSelect(index + 1)}
          >
            <ChevronRight />
          </Button>
        </div>
      </header>
      {/* Keyed so each viewpoint gets its own draft. */}
      <FieldForm key={index} bare schema={schema} hints={hints} value={value} onChange={onChange} />
      <Button
        variant="outline"
        className="border-selection/40 bg-selection-tint text-selection-strong"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          setFailed(false);
          void onRecapture().then((ok) => {
            setBusy(false);
            setFailed(!ok);
          });
        }}
      >
        <Camera /> Recapture from preview
      </Button>
      {failed && (
        <p role="alert" className="text-xs text-destructive">
          The preview did not answer. Wait for the scene to load, then try again.
        </p>
      )}
      <div className="flex items-center justify-between border-t pt-2">
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            aria-label="Move viewpoint earlier"
            disabled={index === 0}
            onClick={() => onMove(index - 1)}
          >
            <ArrowLeft /> Earlier
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-label="Move viewpoint later"
            disabled={index >= count - 1}
            onClick={() => onMove(index + 1)}
          >
            Later <ArrowRight />
          </Button>
        </div>
        <Button variant="ghost" size="sm" aria-label="Delete viewpoint" onClick={onDelete}>
          <Trash2 /> Delete
        </Button>
      </div>
    </section>
  );
}
