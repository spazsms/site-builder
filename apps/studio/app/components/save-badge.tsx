import { Badge } from "@site-builder/ui/components/badge";
import { cn } from "@site-builder/ui/lib/utils";
import type { SaveStatus } from "../lib/use-autosave";

const LABELS: Record<SaveStatus, string> = {
  saved: "Draft saved",
  unsaved: "Unsaved changes",
  saving: "Saving…",
  conflict: "Conflict",
  error: "Save failed, retrying on the next edit",
};

const DOT: Record<SaveStatus, string> = {
  saved: "bg-success-dot",
  unsaved: "bg-muted-foreground",
  saving: "animate-pulse bg-muted-foreground",
  conflict: "bg-destructive",
  error: "bg-destructive",
};

/** The draft's save state, announced politely so a screen reader hears it change. */
export function SaveBadge({ status }: { status: SaveStatus }) {
  return (
    <Badge variant="outline" role="status" className="gap-1.5 px-2.5 text-sm font-normal">
      <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", DOT[status])} />
      {LABELS[status]}
    </Badge>
  );
}
