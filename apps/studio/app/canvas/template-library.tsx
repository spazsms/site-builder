import { TEMPLATES, type TemplateId } from "@site-builder/canvas";
import { Button } from "@site-builder/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@site-builder/ui/components/dialog";
import { cn } from "@site-builder/ui/lib/utils";
import { useState, type ReactNode } from "react";

const FILTERS = ["All", "3D", "Scroll", "Layout"] as const;

/** A part of a picture that moves while its card is hovered or has the focus. */
const move = "motion-safe:transition-transform motion-safe:duration-500";

/** A speaker as the pictures of the 3D templates draw it: a case with its loop and grille. */
const Speaker = ({ className }: { className: string }) => (
  <span className={cn("absolute block h-32 w-28 rounded-[2.5rem]", className)}>
    <span className="absolute -top-5 left-1/2 size-8 -translate-x-1/2 rounded-full border-[6px] border-[#10131c]" />
    <span className="absolute inset-6 bg-[radial-gradient(#10131c_2.5px,transparent_3px)] bg-size-[10px_10px]" />
  </span>
);

/** What each template looks like, drawn with plain boxes, so the library loads no files. */
const PICTURES: Record<TemplateId, ReactNode> = {
  turntable: (
    <span className="absolute inset-0 bg-[#c9d2ff]">
      <Speaker
        className={cn(
          move,
          "top-10 left-[calc(50%-3.5rem)] bg-[#2747c7] group-hover:rotate-12 group-focus-visible:rotate-12",
        )}
      />
    </span>
  ),
  apart: (
    <span className="absolute inset-0 bg-[#f3d3c4]">
      <Speaker
        className={cn(
          move,
          "top-10 left-[calc(50%-5rem)] bg-[#d4440f] group-hover:-translate-x-6 group-focus-visible:-translate-x-6",
        )}
      />
      <Speaker
        className={cn(
          move,
          "top-10 left-[calc(50%-2rem)] bg-[#7a2708] group-hover:translate-x-6 group-focus-visible:translate-x-6",
        )}
      />
    </span>
  ),
  sideways: (
    <span className="absolute inset-0 bg-[#10131c]">
      <span
        className={cn(
          move,
          "absolute inset-y-6 left-5 flex w-[150%] gap-2.5 group-hover:-translate-x-1/3 group-focus-visible:-translate-x-1/3",
        )}
      >
        <span className="flex-3 rounded-md bg-[#f3b79e]" />
        <span className="flex-5 rounded-md bg-[#2747c7]" />
        <span className="flex-3 rounded-md bg-[#e7d9a8]" />
        <span className="flex-5 rounded-md bg-[#2f6b4f]" />
      </span>
    </span>
  ),
  stack: (
    <span className="absolute inset-0 bg-[#e7d9a8]">
      <span className="absolute inset-x-[20%] top-[12%] h-[70%] rounded-lg bg-[#d4440f]" />
      <span
        className={cn(
          move,
          "absolute inset-x-[15%] top-[40%] h-[70%] rounded-lg bg-[#10131c] group-hover:-translate-y-[22%] group-focus-visible:-translate-y-[22%]",
        )}
      />
      <span
        className={cn(
          move,
          "absolute inset-x-[10%] top-[70%] h-[70%] rounded-lg bg-[#fafbfd] group-hover:-translate-y-[44%] group-focus-visible:-translate-y-[44%]",
        )}
      />
    </span>
  ),
  tiles: (
    <span className="absolute inset-0 grid grid-cols-[2fr_1fr_1fr] grid-rows-2 gap-2 bg-[#fafbfd] p-3.5">
      <span
        className={cn(
          move,
          "row-span-2 rounded-lg bg-[#2f6b4f] group-hover:scale-95 group-focus-visible:scale-95",
        )}
      />
      <span
        className={cn(
          move,
          "col-span-2 rounded-lg bg-[#c9d2ff] group-hover:scale-105 group-focus-visible:scale-105",
        )}
      />
      <span
        className={cn(
          move,
          "rounded-full bg-[#d4440f] group-hover:scale-105 group-focus-visible:scale-105",
        )}
      />
      <span
        className={cn(
          move,
          "rounded-lg bg-[#10131c] group-hover:scale-95 group-focus-visible:scale-95",
        )}
      />
    </span>
  ),
  split: (
    <span className="absolute inset-0 bg-[#fafbfd]">
      <span className="absolute inset-y-0 left-0 flex w-1/2 flex-col justify-center gap-2.5 px-5">
        <span
          className={cn(
            move,
            "h-3.5 w-[88%] bg-[#10131c] group-hover:-translate-y-1 group-focus-visible:-translate-y-1",
          )}
        />
        <span
          className={cn(
            move,
            "h-3.5 w-[62%] bg-[#10131c] group-hover:-translate-y-1 group-focus-visible:-translate-y-1",
          )}
        />
        <span
          className={cn(
            move,
            "mt-2.5 h-6 w-16 rounded-md bg-[#2747c7] group-hover:translate-y-1 group-focus-visible:translate-y-1",
          )}
        />
      </span>
      <span className="absolute inset-y-0 right-0 w-1/2 overflow-hidden bg-[#2747c7]">
        <span
          className={cn(
            move,
            "absolute top-1/4 left-[22%] aspect-square w-[90%] rounded-full bg-[#f3b79e] group-hover:scale-105 group-focus-visible:scale-105",
          )}
        />
      </span>
    </span>
  ),
};

/** The templates of a page. Choosing one puts its shapes on the page. */
export function TemplateLibrary({
  onPick,
  onClose,
}: {
  onPick: (id: TemplateId) => void;
  onClose: () => void;
}) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] gap-5 overflow-y-auto p-6 sm:max-w-[1080px]">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3 pr-8">
          <div className="flex-[1_1_320px]">
            <DialogTitle className="text-2xl font-semibold">Templates</DialogTitle>
            <DialogDescription className="mt-1 text-[15px]">
              Each one is made of shapes, so you can move, refill or delete any part.
            </DialogDescription>
          </div>
          <div
            role="group"
            aria-label="Filter templates"
            className="flex gap-0.5 rounded-lg border p-0.5"
          >
            {FILTERS.map((name) => (
              <Button
                key={name}
                size="sm"
                variant={filter === name ? "default" : "ghost"}
                aria-pressed={filter === name}
                onClick={() => setFilter(name)}
              >
                {name}
              </Button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(280px,100%),1fr))] gap-x-5 gap-y-6">
          {TEMPLATES.filter((t) => filter === "All" || t.tag === filter).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onPick(t.id)}
              className="group flex flex-col gap-0.5 rounded-[10px] text-left outline-offset-4 focus-visible:outline-2 focus-visible:outline-ring"
            >
              <span
                aria-hidden="true"
                className="relative mb-2 block h-[196px] w-full overflow-hidden rounded-[10px]"
              >
                {PICTURES[t.id]}
              </span>
              <span className="flex justify-between text-base font-medium">
                {t.name}
                <span className="text-sm font-normal text-muted-foreground">{t.tag}</span>
              </span>
              <span className="text-sm text-muted-foreground">{t.about}</span>
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
