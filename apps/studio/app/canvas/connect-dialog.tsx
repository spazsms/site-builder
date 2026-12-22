import type { Frame, SiteDocument } from "@site-builder/schema";
import { Button } from "@site-builder/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@site-builder/ui/components/dialog";
import { cn } from "@site-builder/ui/lib/utils";
import { Check, Plus } from "lucide-react";
import { FrameThumb } from "./frame-thumb";

export interface ConnectTarget {
  id: string;
  name: string;
  meta: string;
  frame: Frame;
}

/** The modals, or the pages, that an item can be connected to. */
export function connectTargets(
  doc: SiteDocument,
  kind: "modal" | "page",
  openPageId: string,
): ConnectTarget[] {
  if (kind === "modal") {
    return doc.modals.map((m) => ({
      id: m.id,
      name: m.name || "Untitled modal",
      meta: `${m.frame.w} by ${m.frame.h}`,
      frame: m.frame,
    }));
  }
  // Only canvas pages have a picture; a section page is listed without one.
  return doc.pages
    .filter((page) => page.id !== openPageId)
    .map((page) => ({
      id: page.id,
      name: page.seo.title,
      meta: page.path,
      frame: page.canvas ?? { w: 960, h: 600, shapes: [] },
    }));
}

/** "Connect a modal": choose which one the item opens, or make a new one that is connected for you. */
export function ConnectDialog({
  doc,
  kind,
  /** What the question names: “Pre-order Mote”. */
  subject,
  openPageId,
  current,
  onPick,
  onCreate,
  onClose,
}: {
  doc: SiteDocument;
  kind: "modal" | "page";
  subject: string;
  openPageId: string;
  current: string | null;
  onPick: (id: string) => void;
  onCreate: () => void;
  onClose: () => void;
}) {
  const list = connectTargets(doc, kind, openPageId);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[460px]">
        <DialogHeader>
          <DialogTitle className="text-[22px]">Connect a {kind}</DialogTitle>
          <DialogDescription>
            Which {kind} should {subject} open?
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          {list.length === 0 && (
            <p className="text-sm text-muted-foreground">
              {kind === "modal"
                ? "There are no modals yet. Create one and it will be connected for you."
                : "There are no other pages yet. Create one and it will be connected for you."}
            </p>
          )}
          {list.map((target) => (
            <button
              key={target.id}
              type="button"
              aria-pressed={target.id === current}
              onClick={() => onPick(target.id)}
              className={cn(
                "flex items-center gap-3 rounded-xl border-2 p-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-(--cv-sig)",
                target.id === current ? "border-(--cv-sig)" : "border-border",
              )}
            >
              <FrameThumb frame={target.frame} background={doc.theme.colors.bg} />
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-base font-medium">{target.name}</span>
                <span className="text-sm text-muted-foreground">{target.meta}</span>
              </span>
              {target.id === current && (
                <span className="ml-auto flex items-center gap-1.5 text-sm">
                  <Check className="size-[18px]" aria-hidden="true" />
                  Connected
                </span>
              )}
            </button>
          ))}
        </div>
        <Button type="button" variant="outline" className="h-11" onClick={onCreate}>
          <Plus aria-hidden="true" />
          Create a new {kind}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
