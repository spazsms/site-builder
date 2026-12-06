import { parkedAt, type Viewpoint } from "@site-builder/blocks";
import { Slider } from "@site-builder/ui/components/slider";

/**
 * The scroll position of the selected scene, with one marker per viewpoint. Dragging the slider or
 * pressing a marker scrolls the preview; the preview's own scrolling moves the slider.
 */
export function ScrollScrubber({
  viewpoints,
  progress,
  hold,
  selected,
  onScrub,
  onScrubEnd,
  onSelectViewpoint,
}: {
  viewpoints: Viewpoint[];
  /** 0 to 1 through the section. */
  progress: number;
  /** The block's `hold` prop, to tell when the camera is parked. */
  hold: number | undefined;
  /** The selected viewpoint's index. */
  selected: number | null;
  onScrub: (progress: number) => void;
  onScrubEnd: () => void;
  onSelectViewpoint: (index: number) => void;
}) {
  const parked = parkedAt(progress, viewpoints.length, hold);
  return (
    <section aria-label="Scroll position" className="rounded-xl border bg-card px-4 py-3">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="font-semibold">Scroll position</h2>
        <p className="text-xs text-muted-foreground" aria-live="off">
          {Math.round(progress * 100)}%{parked !== null && ` · paused at viewpoint ${parked + 1}`}
        </p>
      </div>
      <div className="px-4">
        <Slider
          aria-label="Scroll position"
          min={0}
          max={1}
          step={0.001}
          value={[progress]}
          onValueChange={([value]) => onScrub(value ?? 0)}
          onValueCommit={onScrubEnd}
        />
        {/* The slider's thumb stays inside its track, so the markers share its 8 px inset. */}
        <ol className="relative mx-2 mt-2 h-10">
          {viewpoints.map((viewpoint, index) => (
            <li
              key={index}
              className="absolute top-0 -translate-x-1/2"
              style={{ left: `${viewpoint.progress * 100}%` }}
            >
              <button
                type="button"
                aria-label={`Go to viewpoint ${index + 1}: ${viewpoint.label}`}
                aria-current={selected === index}
                onClick={() => onSelectViewpoint(index)}
                className="flex flex-col items-center gap-1 rounded-md px-1 text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-[current=true]:font-semibold aria-[current=true]:text-selection-strong"
              >
                <span
                  aria-hidden="true"
                  className="size-2.5 rounded-full border border-input bg-card in-aria-[current=true]:border-selection in-aria-[current=true]:bg-selection"
                />
                <span className="max-w-20 truncate">{viewpoint.label}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
