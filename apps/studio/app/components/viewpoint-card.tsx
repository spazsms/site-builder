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
  noun,
  recaptureLabel = "Recapture from preview",
  index,
  count,
  value,
  schema,
  hints,
  readOnly = false,
  onSelect,
  onChange,
  onMove,
  onDelete,
  onRecapture,
}: {
  index: number;
  count: number;
  /** What the entries are called, in the singular: viewpoint, milestone or section. */
  noun: string;
  recaptureLabel?: string;
  /** The entry's own props. */
  value: unknown;
  schema: z.ZodType;
  hints: Hints;
  /** A role that may not edit: the fields, Recapture, Move and Delete are disabled. */
  readOnly?: boolean;
  onSelect: (index: number) => void;
  onChange: (value: unknown, group: string) => void;
  onMove: (to: number) => void;
  onDelete: () => void;
  /** Reads the preview's camera into the entry. Resolves with why it did not, or null. Absent for a block with no camera. */
  onRecapture?: () => Promise<string | null>;
}) {
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const named = value as { label?: string; heading?: string } | null;
  const label = named?.label ?? named?.heading;
  const Noun = noun.charAt(0).toUpperCase() + noun.slice(1);

  return (
    <section
      aria-label={`${Noun} ${index + 1}`}
      className="grid gap-3 rounded-lg border bg-card p-3"
    >
      <header className="flex items-center justify-between gap-2">
        <h3 className="min-w-0 truncate text-sm font-semibold">
          {Noun} {index + 1}
          {label ? ` · ${label}` : ""}
        </h3>
        <div className="flex shrink-0 items-center">
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Previous ${noun}`}
            disabled={index === 0}
            onClick={() => onSelect(index - 1)}
          >
            <ChevronLeft />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Next ${noun}`}
            disabled={index >= count - 1}
            onClick={() => onSelect(index + 1)}
          >
            <ChevronRight />
          </Button>
        </div>
      </header>
      {/* Keyed so each viewpoint gets its own draft. */}
      <FieldForm
        key={index}
        bare
        disabled={readOnly}
        schema={schema}
        hints={hints}
        value={value}
        onChange={onChange}
      />
      {onRecapture && (
        <Button
          variant="outline"
          className="border-selection/40 bg-selection-tint text-selection-strong"
          disabled={busy || readOnly}
          onClick={() => {
            setBusy(true);
            setFailure(null);
            void onRecapture().then((reason) => {
              setBusy(false);
              setFailure(reason);
            });
          }}
        >
          <Camera /> {recaptureLabel}
        </Button>
      )}
      {failure && (
        <p role="alert" className="text-xs text-destructive">
          {failure}
        </p>
      )}
      <div className="flex items-center justify-between border-t pt-2">
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Move ${noun} earlier`}
            disabled={readOnly || index === 0}
            onClick={() => onMove(index - 1)}
          >
            <ArrowLeft /> Earlier
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Move ${noun} later`}
            disabled={readOnly || index >= count - 1}
            onClick={() => onMove(index + 1)}
          >
            Later <ArrowRight />
          </Button>
        </div>
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Delete ${noun}`}
          disabled={readOnly}
          onClick={onDelete}
        >
          <Trash2 /> Delete
        </Button>
      </div>
    </section>
  );
}
