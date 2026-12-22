import { isOnFrame } from "@site-builder/canvas";
import type { Frame, Shape, SiteDocument } from "@site-builder/schema";
import { Button } from "@site-builder/ui/components/button";
import { cn } from "@site-builder/ui/lib/utils";
import { Circle, FileText, Globe, Pin, Spline, Square } from "lucide-react";
import type { ReactNode } from "react";

const SHAPE_ICON: Record<Shape["type"], ReactNode> = {
  rect: <Square />,
  sphere: <Globe />,
  free: <Spline />,
  sketch: <Spline />,
  loose: <Circle className="fill-current" />,
};

export const pageLabel = (path: string) => (path === "/" ? "Home" : path);

/** The pages of the site, and what is on the open page. */
export function PagesPanel({
  doc,
  pageId,
  frame,
  onSelectPage,
}: {
  doc: SiteDocument;
  pageId: string;
  frame: Frame;
  onSelectPage: (id: string) => void;
}) {
  const { shapes } = frame;
  return (
    <nav
      aria-label="Pages and shapes"
      className="absolute top-[76px] left-4 z-10 flex max-h-[calc(100%-190px)] w-56 flex-col gap-0.5 overflow-y-auto rounded-xl border bg-card p-2 text-card-foreground"
    >
      <h2 className="px-2.5 pt-1 pb-0.5 text-[13px] font-medium text-muted-foreground">Pages</h2>
      <ul className="flex flex-col gap-0.5">
        {doc.pages.map((page) => (
          <li key={page.id}>
            <Button
              variant="ghost"
              aria-current={page.id === pageId ? "page" : undefined}
              onClick={() => onSelectPage(page.id)}
              className={cn(
                "h-9 w-full justify-start gap-2.5 px-2.5 font-normal",
                page.id === pageId && "bg-accent font-medium",
              )}
            >
              <FileText />
              <span className="truncate">{pageLabel(page.path)}</span>
              <span className="ml-auto text-xs text-muted-foreground">{page.path}</span>
            </Button>
          </li>
        ))}
      </ul>
      {/* The list keeps the order of the document, which is the paint order. */}
      <h2 className="mt-3 px-2.5 pb-0.5 text-[13px] font-medium text-muted-foreground">
        On this page
      </h2>
      {shapes.length === 0 ? (
        <p className="px-2.5 pb-2 text-muted-foreground">Nothing here yet.</p>
      ) : (
        <ul className="flex flex-col gap-0.5">
          {shapes.map((shape) => {
            // A shape off the page is a draft: it stays in the document but is not on the site.
            const draft = !isOnFrame(shape, frame, true);
            return (
              <li
                key={shape.id}
                className="flex h-9 items-center gap-2.5 rounded-lg px-2.5 [&_svg]:size-4 [&_svg]:shrink-0"
              >
                {SHAPE_ICON[shape.type]}
                <span className="truncate">{shape.name || shape.type}</span>
                {draft && <span className="ml-auto text-[13px] text-muted-foreground">Draft</span>}
                <Pin
                  className={cn(
                    draft ? "" : "ml-auto",
                    shape.pinned ? "fill-current text-muted-foreground" : "text-(--cv-sig)",
                  )}
                  aria-label={shape.pinned ? "Pinned to the page" : "Floats over the page"}
                  role="img"
                />
              </li>
            );
          })}
        </ul>
      )}
    </nav>
  );
}
